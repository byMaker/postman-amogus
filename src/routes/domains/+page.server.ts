import { db } from '$lib/server/db';
import { domains, users, aliases, aliasesDomains, dkimRequiredDomains } from '$lib/server/db/schema';
import { escapeLike, getFormString, isValidDomain } from '$lib/utils/validation';
import { eq, like, or, sql } from 'drizzle-orm';
import type { Actions } from './$types';

export async function load() {
	const allDomains = await db.select().from(domains);
	const allUsers = await db.select({
		id: users.id,
		domain: users.domain
	}).from(users);
	const allAliases = await db.select().from(aliases);
	const allDkim = await db.select().from(dkimRequiredDomains);
	const allDomainAliases = await db.select().from(aliasesDomains);

	const enrichedDomains = allDomains.map(d => {
		const mailboxesCount = allUsers.filter(u => u.domain === d.domain).length;
		// Aliases that end with @domain
		const aliasesCount = allAliases.filter(a => a.alias.endsWith(`@${d.domain}`)).length;
		const dkimActive = allDkim.some(dk => dk.domain === d.domain);
		const domainAliasesList = allDomainAliases.filter(da => da.targetDomain === d.domain);
		
		return {
			...d,
			mailboxesCount,
			aliasesCount,
			dkimActive,
			domainAliases: domainAliasesList
		};
	});

	return {
		domains: enrichedDomains
	};
}

export const actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const newDomain = getFormString(data, 'domain').toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;
		const backupmx = data.get('backupmx') ? 1 : 0;
		const dkimActive = data.get('dkimActive') === 'on';

		if (!isValidDomain(newDomain)) {
			return { success: false, error: 'Invalid domain name.' };
		}
		if (description.length > 255) {
			return { success: false, error: 'Description must not exceed 255 characters.' };
		}

		try {
			await db.transaction(async (tx) => {
				await tx.insert(domains).values({
					domain: newDomain,
					description,
					active,
					backupmx
				});
				if (dkimActive) {
					const existingDkim = await tx.select().from(dkimRequiredDomains).where(eq(dkimRequiredDomains.domain, newDomain));
					if (existingDkim.length === 0) {
						await tx.insert(dkimRequiredDomains).values({ domain: newDomain, description: '', active: 1 });
					}
				}
			});
			return { success: true, message: 'Domain created' };
		} catch (error) {
			return { success: false, error: 'Could not create domain. It may already exist.' };
		}
	},

	update: async ({ request }) => {
		const data = await request.formData();
		const originalDomain = getFormString(data, 'originalDomain').toLowerCase();
		const updatedDomain = getFormString(data, 'domain').toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;
		const backupmx = data.get('backupmx') ? 1 : 0;
		const dkimActive = data.get('dkimActive') === 'on';

		if (!isValidDomain(originalDomain) || !isValidDomain(updatedDomain)) {
			return { success: false, error: 'Invalid domain name.' };
		}
		if (description.length > 255) {
			return { success: false, error: 'Description must not exceed 255 characters.' };
		}

		try {
			const escapedOriginalPattern = `%@${escapeLike(originalDomain)}`;
			await db.transaction(async (tx) => {
				if (originalDomain !== updatedDomain) {
					// Update dependents before updating the domain itself
					await tx.update(users).set({ domain: updatedDomain }).where(eq(users.domain, originalDomain));
					
					await tx.execute(sql`UPDATE aliases SET alias = REPLACE(alias, CONCAT('@', ${originalDomain}), CONCAT('@', ${updatedDomain})) WHERE alias LIKE ${escapedOriginalPattern}`);
					await tx.execute(sql`UPDATE aliases SET target = REPLACE(target, CONCAT('@', ${originalDomain}), CONCAT('@', ${updatedDomain})) WHERE target LIKE ${escapedOriginalPattern}`);

					await tx.update(aliasesDomains).set({ aliasDomain: updatedDomain }).where(eq(aliasesDomains.aliasDomain, originalDomain));
					await tx.update(aliasesDomains).set({ targetDomain: updatedDomain }).where(eq(aliasesDomains.targetDomain, originalDomain));
				}

				await tx.update(domains)
					.set({ domain: updatedDomain, description, active, backupmx })
					.where(eq(domains.domain, originalDomain));
				
				if (dkimActive) {
					const existingDkim = await tx.select().from(dkimRequiredDomains).where(eq(dkimRequiredDomains.domain, updatedDomain));
					if (existingDkim.length === 0) {
						await tx.insert(dkimRequiredDomains).values({ domain: updatedDomain, description: '', active: 1 });
					}
				} else {
					await tx.delete(dkimRequiredDomains).where(eq(dkimRequiredDomains.domain, updatedDomain));
				}
			});
			
			return { success: true, message: 'Domain updated' };
		} catch (error) {
			return { success: false, error: 'Could not update domain.' };
		}
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		const domain = getFormString(data, 'domain').toLowerCase();
		const cascade = data.get('cascade') === 'true';

		if (!isValidDomain(domain)) {
			return { success: false, error: 'Invalid domain name.' };
		}

		try {
			const escapedDomainPattern = `%@${escapeLike(domain)}`;
			await db.transaction(async (tx) => {
				if (cascade) {
					await tx.delete(users).where(eq(users.domain, domain));
					await tx.delete(aliases).where(
						or(
							like(aliases.alias, escapedDomainPattern),
							like(aliases.target, escapedDomainPattern)
						)
					);
					await tx.delete(aliasesDomains).where(
						or(
							eq(aliasesDomains.aliasDomain, domain),
							eq(aliasesDomains.targetDomain, domain)
						)
					);
				}
				await tx.delete(domains).where(eq(domains.domain, domain));
			});
			return { success: true, message: 'Domain deleted' };
		} catch (error) {
			return { success: false, error: 'Could not delete domain. Are there mailboxes attached?' };
		}
	},

	toggleDkim: async ({ request }) => {
		const data = await request.formData();
		const domain = getFormString(data, 'domain').toLowerCase();
		const dkimActive = data.get('dkimActive') === 'on';

		if (!isValidDomain(domain)) {
			return { success: false, error: 'Invalid domain name.' };
		}

		try {
			if (dkimActive) {
				const existingDkim = await db.select().from(dkimRequiredDomains).where(eq(dkimRequiredDomains.domain, domain));
				if (existingDkim.length === 0) {
					await db.insert(dkimRequiredDomains).values({ domain, description: '', active: 1 });
				}
			} else {
				await db.delete(dkimRequiredDomains).where(eq(dkimRequiredDomains.domain, domain));
			}
			return { success: true };
		} catch (error) {
			return { success: false, error: 'Failed to update DKIM settings' };
		}
	},

	addDomainAlias: async ({ request }) => {
		const data = await request.formData();
		const aliasDomain = getFormString(data, 'aliasDomain').toLowerCase();
		const targetDomain = getFormString(data, 'targetDomain').toLowerCase();

		if (!isValidDomain(aliasDomain) || !isValidDomain(targetDomain)) {
			return { success: false, error: 'Invalid domain alias.' };
		}

		try {
			await db.insert(aliasesDomains).values({
				aliasDomain,
				targetDomain,
				active: 1,
				description: ''
			});
			return { success: true };
		} catch (error) {
			return { success: false, error: 'Alias domain already exists or invalid' };
		}
	},

	deleteDomainAlias: async ({ request }) => {
		const data = await request.formData();
		const aliasDomain = getFormString(data, 'aliasDomain').toLowerCase();

		if (!isValidDomain(aliasDomain)) {
			return { success: false, error: 'Invalid domain alias.' };
		}

		try {
			await db.delete(aliasesDomains).where(eq(aliasesDomains.aliasDomain, aliasDomain));
			return { success: true };
		} catch (error) {
			return { success: false, error: 'Failed to delete domain alias' };
		}
	}
} satisfies Actions;
