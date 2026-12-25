import { db } from '$lib/server/db';
import { users, domains, quota, aliases, aliasesDomains } from '$lib/server/db/schema';
import { sha512Crypt } from '$lib/server/password';
import { getFormString, isValidDomain, isValidLocalPart, parseNonNegativeInt } from '$lib/utils/validation';
import { eq } from 'drizzle-orm';
import type { Actions } from './$types';

export async function load() {
	const allUsers = await db.select({
		id: users.id,
		fullName: users.fullName,
		localPart: users.localPart,
		domain: users.domain,
		quotaMb: users.quotaMb,
		quotaMessages: users.quotaMessages,
		active: users.active,
		useForAliasesDomains: users.useForAliasesDomains,
		description: users.description
	}).from(users);
	const allDomains = await db.select().from(domains).where(eq(domains.active, 1));
	const allQuotas = await db.select().from(quota);
	const allAliases = await db.select().from(aliases);
	const allAliasesDomains = await db.select().from(aliasesDomains);

	const usersWithQuota = allUsers.map(u => {
		const email = `${u.localPart}@${u.domain}`;
		const q = allQuotas.find(q => q.email === email);
		return {
			...u,
			usedBytes: q?.bytes || 0,
			usedMessages: q?.messages || 0
		};
	});

	return {
		users: usersWithQuota,
		domains: allDomains,
		aliases: allAliases,
		aliasesDomains: allAliasesDomains
	};
}

export const actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const localPart = getFormString(data, 'localPart').toLowerCase();
		const domain = getFormString(data, 'domain').toLowerCase();
		const fullName = getFormString(data, 'fullName');
		const rawPassword = data.get('password');
		const password = typeof rawPassword === 'string' ? rawPassword : '';
		const quotaMb = parseNonNegativeInt(data.get('quotaMb'));
		const quotaMessages = parseNonNegativeInt(data.get('quotaMessages'));
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;
		const useForAliasesDomains = data.get('useForAliasesDomains') ? 1 : 0;

		if (!isValidLocalPart(localPart) || !isValidDomain(domain)) {
			return { success: false, error: 'Invalid mailbox address.' };
		}
		if (password.length === 0 || password.length > 256) {
			return { success: false, error: 'Password must be between 1 and 256 characters.' };
		}
		if (quotaMb === null || quotaMessages === null) {
			return { success: false, error: 'Quotas must be non-negative integers.' };
		}
		if (fullName.length > 255 || description.length > 255) {
			return { success: false, error: 'Text fields must not exceed 255 characters.' };
		}

		try {
			const passwordHash = sha512Crypt(password);

			await db.insert(users).values({
				localPart,
				domain,
				fullName,
				password: passwordHash,
				quotaMb,
				quotaMessages,
				description,
				active,
				useForAliasesDomains
			});
			return { success: true, message: 'Mailbox created' };
		} catch (error) {
			console.error(error);
			return { success: false, error: 'Could not create mailbox. Email might already exist.' };
		}
	},

	update: async ({ request }) => {
		const data = await request.formData();
		const id = Number(getFormString(data, 'id'));
		const fullName = getFormString(data, 'fullName');
		const rawPassword = data.get('password');
		const password = typeof rawPassword === 'string' ? rawPassword : '';
		const quotaMb = parseNonNegativeInt(data.get('quotaMb'));
		const quotaMessages = parseNonNegativeInt(data.get('quotaMessages'));
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;
		const useForAliasesDomains = data.get('useForAliasesDomains') ? 1 : 0;

		if (!Number.isInteger(id) || id <= 0) {
			return { success: false, error: 'Invalid mailbox ID.' };
		}
		if (password.length > 256) {
			return { success: false, error: 'Password must not exceed 256 characters.' };
		}
		if (quotaMb === null || quotaMessages === null) {
			return { success: false, error: 'Quotas must be non-negative integers.' };
		}
		if (fullName.length > 255 || description.length > 255) {
			return { success: false, error: 'Text fields must not exceed 255 characters.' };
		}

		try {
			const updateData: {
				fullName: string;
				quotaMb: number;
				quotaMessages: number;
				description: string;
				active: number;
				useForAliasesDomains: number;
				password?: string;
			} = {
				fullName,
				quotaMb,
				quotaMessages,
				description,
				active,
				useForAliasesDomains
			};

			if (password.length > 0) {
				updateData.password = sha512Crypt(password);
			}

			await db.update(users).set(updateData).where(eq(users.id, id));
			return { success: true, message: 'Mailbox updated' };
		} catch (error) {
			console.error(error);
			return { success: false, error: 'Could not update mailbox.' };
		}
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		const id = Number(getFormString(data, 'id'));

		if (!Number.isInteger(id) || id <= 0) {
			return { success: false, error: 'Invalid mailbox ID.' };
		}

		try {
			await db.delete(users).where(eq(users.id, id));
			return { success: true, message: 'Mailbox deleted' };
		} catch (error) {
			console.error(error);
			return { success: false, error: 'Could not delete mailbox.' };
		}
	}
} satisfies Actions;
