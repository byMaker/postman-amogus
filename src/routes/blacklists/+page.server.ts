import { db } from '$lib/server/db';
import { blackDomains, blackEmails, blackIps, dnsgBlacklist, dkimRequiredDomains } from '$lib/server/db/schema';
import {
	getFormString,
	isValidDnsblPattern,
	isValidEmail,
	isValidIpOrCidr,
	isValidListDomain
} from '$lib/utils/validation';
import type { Actions } from './$types';
import { eq } from 'drizzle-orm';

function isValidBlacklistTarget(table: string, target: string): boolean {
	switch (table) {
		case 'blackDomains':
		case 'dkimRequiredDomains':
			return isValidListDomain(target);
		case 'blackEmails':
			return isValidEmail(target);
		case 'blackIps':
			return isValidIpOrCidr(target);
		case 'dnsgBlacklist':
			return isValidDnsblPattern(target);
		default:
			return false;
	}
}

export async function load() {
	return {
		blackDomains: await db.select().from(blackDomains),
		blackEmails: await db.select().from(blackEmails),
		blackIps: await db.select().from(blackIps),
		dnsgBlacklist: await db.select().from(dnsgBlacklist),
		dkimRequiredDomains: await db.select().from(dkimRequiredDomains)
	};
}

export const actions = {
	create: async ({ request }) => {
		const data = await request.formData();
		const table = getFormString(data, 'table');
		const rawTarget = getFormString(data, 'target');
		const target = table === 'blackIps' ? rawTarget : rawTarget.toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;

		if (!isValidBlacklistTarget(table, target)) {
			return { success: false, error: 'Invalid target format or unknown table.' };
		}
		if (description.length > (table === 'dnsgBlacklist' ? 60 : 255)) {
			return { success: false, error: 'Description exceeds maximum length.' };
		}

		try {
			switch (table) {
				case 'blackDomains': await db.insert(blackDomains).values({ domain: target, description, active }); break;
				case 'blackEmails': await db.insert(blackEmails).values({ email: target, description, active }); break;
				case 'blackIps': await db.insert(blackIps).values({ host: target, description, active }); break;
				case 'dnsgBlacklist': await db.insert(dnsgBlacklist).values({ dnsDomain: target, dnsDescription: description, dnsgKey: active }); break;
				case 'dkimRequiredDomains': await db.insert(dkimRequiredDomains).values({ domain: target, description, active }); break;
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
		const id = getFormString(data, 'id');
		const rawTarget = getFormString(data, 'target');
		const target = table === 'blackIps' ? rawTarget : rawTarget.toLowerCase();
		const description = getFormString(data, 'description');
		const active = data.get('active') ? 1 : 0;

		if (!isValidBlacklistTarget(table, target)) {
			return { success: false, error: 'Invalid target format or unknown table.' };
		}
		if (description.length > (table === 'dnsgBlacklist' ? 60 : 255)) {
			return { success: false, error: 'Description exceeds maximum length.' };
		}

		const numericId = Number(id);
		if (table === 'dnsgBlacklist') {
			if (!isValidDnsblPattern(id)) {
				return { success: false, error: 'Invalid entry ID.' };
			}
		} else if (!Number.isInteger(numericId) || numericId <= 0) {
			return { success: false, error: 'Invalid entry ID.' };
		}

		try {
			switch (table) {
				case 'blackDomains':
					await db.update(blackDomains).set({ domain: target, description, active }).where(eq(blackDomains.id, numericId));
					break;
				case 'blackEmails':
					await db.update(blackEmails).set({ email: target, description, active }).where(eq(blackEmails.id, numericId));
					break;
				case 'blackIps':
					await db.update(blackIps).set({ host: target, description, active }).where(eq(blackIps.id, numericId));
					break;
				case 'dnsgBlacklist':
					await db.update(dnsgBlacklist).set({ dnsDomain: target, dnsDescription: description, dnsgKey: active }).where(eq(dnsgBlacklist.dnsDomain, id));
					break;
				case 'dkimRequiredDomains':
					await db.update(dkimRequiredDomains).set({ domain: target, description, active }).where(eq(dkimRequiredDomains.id, numericId));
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
		const id = getFormString(data, 'id');

		const numericId = Number(id);
		if (table === 'dnsgBlacklist') {
			if (!isValidDnsblPattern(id)) {
				return { success: false, error: 'Invalid entry ID.' };
			}
		} else if (!Number.isInteger(numericId) || numericId <= 0) {
			return { success: false, error: 'Invalid entry ID.' };
		}

		try {
			switch (table) {
				case 'blackDomains': await db.delete(blackDomains).where(eq(blackDomains.id, numericId)); break;
				case 'blackEmails': await db.delete(blackEmails).where(eq(blackEmails.id, numericId)); break;
				case 'blackIps': await db.delete(blackIps).where(eq(blackIps.id, numericId)); break;
				case 'dnsgBlacklist': await db.delete(dnsgBlacklist).where(eq(dnsgBlacklist.dnsDomain, id)); break;
				case 'dkimRequiredDomains': await db.delete(dkimRequiredDomains).where(eq(dkimRequiredDomains.id, numericId)); break;
				default: return { success: false, error: 'Unknown table' };
			}
			return { success: true, message: 'Entry deleted' };
		} catch (error) {
			return { success: false, error: 'Could not delete entry.' };
		}
	}
} satisfies Actions;
