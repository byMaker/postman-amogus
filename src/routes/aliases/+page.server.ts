import { db } from '$lib/server/db';
import { aliases, users, domains } from '$lib/server/db/schema';
import { getFormString, isValidEmail } from '$lib/utils/validation';
import { eq } from 'drizzle-orm';
import type { Actions } from './$types';

export async function load() {
	const allAliases = await db.select().from(aliases);
	const allUsers = await db.select({
		id: users.id,
		localPart: users.localPart,
		domain: users.domain
	}).from(users).where(eq(users.active, 1));
	const allDomains = await db.select().from(domains).where(eq(domains.active, 1));

	return {
		aliases: allAliases,
		users: allUsers,
		domains: allDomains
	};
}

export const actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const alias = getFormString(data, 'alias').toLowerCase();
		const target = getFormString(data, 'target').toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;

		if (!isValidEmail(alias) || !isValidEmail(target)) {
			return { success: false, error: 'Invalid alias or target email address.' };
		}
		if (description.length > 255) {
			return { success: false, error: 'Description must not exceed 255 characters.' };
		}

		try {
			// Protection against alias chaining
			const targetIsAlias = await db.select().from(aliases).where(eq(aliases.alias, target));
			if (targetIsAlias.length > 0) {
				return { success: false, error: 'Target cannot be another alias (chaining is forbidden).' };
			}

			const aliasIsTarget = await db.select().from(aliases).where(eq(aliases.target, alias));
			if (aliasIsTarget.length > 0) {
				return { success: false, error: 'This address is already used as a target by another alias.' };
			}

			await db.insert(aliases).values({
				alias,
				target,
				description,
				active
			});
			return { success: true, message: 'Alias created' };
		} catch (error) {
			console.error(error);
			return { success: false, error: 'Could not create alias. It might already exist.' };
		}
	},

	update: async ({ request }) => {
		const data = await request.formData();
		const originalAlias = getFormString(data, 'originalAlias').toLowerCase();
		const newAlias = getFormString(data, 'alias').toLowerCase();
		const target = getFormString(data, 'target').toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;

		if (!isValidEmail(originalAlias) || !isValidEmail(newAlias) || !isValidEmail(target)) {
			return { success: false, error: 'Invalid alias or target email address.' };
		}
		if (description.length > 255) {
			return { success: false, error: 'Description must not exceed 255 characters.' };
		}

		try {
			// Protection against alias chaining
			const targetIsAlias = await db.select().from(aliases).where(eq(aliases.alias, target));
			if (targetIsAlias.length > 0 && targetIsAlias[0].alias !== originalAlias) {
				return { success: false, error: 'Target cannot be another alias (chaining is forbidden).' };
			}

			const aliasIsTarget = await db.select().from(aliases).where(eq(aliases.target, newAlias));
			if (aliasIsTarget.length > 0 && aliasIsTarget.some(a => a.alias !== originalAlias)) {
				return { success: false, error: 'This alias name is already used as a target by another alias.' };
			}

			await db.update(aliases).set({
				alias: newAlias,
				target,
				description,
				active
			}).where(eq(aliases.alias, originalAlias));
			return { success: true, message: 'Alias updated' };
		} catch (error) {
			console.error(error);
			return { success: false, error: 'Could not update alias.' };
		}
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		const aliasId = getFormString(data, 'alias').toLowerCase();

		if (!isValidEmail(aliasId)) {
			return { success: false, error: 'Invalid alias email address.' };
		}

		try {
			await db.delete(aliases).where(eq(aliases.alias, aliasId));
			return { success: true, message: 'Alias deleted' };
		} catch (error) {
			console.error(error);
			return { success: false, error: 'Could not delete alias.' };
		}
	}
} satisfies Actions;
