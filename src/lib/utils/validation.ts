export function getFormString(data: FormData, key: string): string {
	const value = data.get(key);
	return typeof value === 'string' ? value.trim() : '';
}

export function escapeLike(value: string): string {
	return value.replace(/[%_\\]/g, '\\$&');
}

export function isValidDomain(value: string): boolean {
	return value.length > 0 && value.length <= 255 && /^([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(value);
}

export function isValidListDomain(value: string): boolean {
	return value.length > 0 && value.length <= 255 && /^([a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]{2,}$/.test(value);
}

export function isValidEmail(value: string): boolean {
	return value.length > 0 && value.length <= 255 && /^[^@\s]+@[^@\s]+\.[^@\s0-9]{2,}$/.test(value);
}

export function isValidLocalPart(value: string): boolean {
	return value.length > 0 && value.length <= 64 && /^[a-zA-Z0-9._%+-]+$/.test(value);
}

export function isValidIpOrCidr(value: string): boolean {
	if (value.length === 0 || value.length > 45) return false;
	if (!/^([0-9]{1,3}\.){3}[0-9]{1,3}(\/([0-9]|[1-2][0-9]|3[0-2]))?$/.test(value)) {
		return false;
	}
	const [ip] = value.split('/');
	const octets = ip.split('.').map(Number);
	return octets.every((octet) => octet >= 0 && octet <= 255);
}

export function isValidDnsblPattern(value: string): boolean {
	return value.length > 0 && value.length <= 255 && /^[a-zA-Z0-9.\-%]+$/.test(value);
}

export function parseNonNegativeInt(raw: FormDataEntryValue | null): number | null {
	if (raw === null) return 0;
	if (typeof raw !== 'string') return null;
	const trimmed = raw.trim();
	if (trimmed === '') return 0;
	if (!/^\d+$/.test(trimmed)) return null;
	const num = Number(trimmed);
	return Number.isSafeInteger(num) ? num : null;
}

