import { db } from '$lib/server/db';
import { whiteDomains, whiteEmails, whiteIps } from '$lib/server/db/schema';
import {
	getFormString,
	isValidEmail,
	isValidIpOrCidr,
	isValidListDomain
} from '$lib/utils/validation';
import type { Actions } from './$types';
import { eq } from 'drizzle-orm';

function isValidWhitelistTarget(table: string, target: string): boolean {
	switch (table) {
		case 'whiteDomains':
			return isValidListDomain(target);
		case 'whiteEmails':
			return isValidEmail(target);
		case 'whiteIps':
			return isValidIpOrCidr(target);
		default:
			return false;
	}
}

export async function load() {
	return {
		whiteDomains: await db.select().from(whiteDomains),
		whiteEmails: await db.select().from(whiteEmails),
		whiteIps: await db.select().from(whiteIps)
	};
}

export const actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const table = getFormString(data, 'table');
		const rawTarget = getFormString(data, 'target');
		const target = table === 'whiteIps' ? rawTarget : rawTarget.toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;

		if (!isValidWhitelistTarget(table, target)) {
			return { success: false, error: 'Invalid target format or unknown table.' };
		}
		if (description.length > 255) {
			return { success: false, error: 'Description must not exceed 255 characters.' };
		}

		try {
			switch (table) {
				case 'whiteDomains': await db.insert(whiteDomains).values({ domain: target, description, active }); break;
				case 'whiteEmails': await db.insert(whiteEmails).values({ email: target, description, active }); break;
				case 'whiteIps': await db.insert(whiteIps).values({ host: target, description, active }); break;
				default: return { success: false, error: 'Unknown table' };
			}
			return { success: true, message: 'Entry created' };
		} catch (error) {
			return { success: false, error: 'Could not create entry. It may already exist.' };
		}
	},

	update: async ({ request }) => {
		const data = await request.formData();
		const table = getFormString(data, 'table');
		const id = Number(getFormString(data, 'id'));
		const rawTarget = getFormString(data, 'target');
		const target = table === 'whiteIps' ? rawTarget : rawTarget.toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;

		if (!isValidWhitelistTarget(table, target)) {
			return { success: false, error: 'Invalid target format or unknown table.' };
		}
		if (!Number.isInteger(id) || id <= 0) {
			return { success: false, error: 'Invalid entry ID.' };
		}
		if (description.length > 255) {
			return { success: false, error: 'Description must not exceed 255 characters.' };
		}

		try {
			switch (table) {
				case 'whiteDomains':
					await db.update(whiteDomains).set({ domain: target, description, active }).where(eq(whiteDomains.id, id));
					break;
				case 'whiteEmails':
					await db.update(whiteEmails).set({ email: target, description, active }).where(eq(whiteEmails.id, id));
					break;
				case 'whiteIps':
					await db.update(whiteIps).set({ host: target, description, active }).where(eq(whiteIps.id, id));
					break;
				default:
					return { success: false, error: 'Unknown table' };
			}
			return { success: true, message: 'Entry updated' };
		} catch (error) {
			return { success: false, error: 'Could not update entry.' };
		}
	},

	delete: async ({ request }) => {
		const data = await request.formData();
		const table = getFormString(data, 'table');
		const id = Number(getFormString(data, 'id'));

		if (!Number.isInteger(id) || id <= 0) {
			return { success: false, error: 'Invalid entry ID.' };
		}

		try {
			switch (table) {
				case 'whiteDomains': await db.delete(whiteDomains).where(eq(whiteDomains.id, id)); break;
				case 'whiteEmails': await db.delete(whiteEmails).where(eq(whiteEmails.id, id)); break;
				case 'whiteIps': await db.delete(whiteIps).where(eq(whiteIps.id, id)); break;
				default: return { success: false, error: 'Unknown table' };
			}
			return { success: true, message: 'Entry deleted' };
		} catch (error) {
			return { success: false, error: 'Could not delete entry.' };
		}
	}
} satisfies Actions;
