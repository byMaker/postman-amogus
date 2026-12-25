import { describe, it, expect } from 'vitest';
import {
	getFormString,
	escapeLike,
	isValidDomain,
	isValidListDomain,
	isValidEmail,
	isValidLocalPart,
	isValidIpOrCidr,
	isValidDnsblPattern,
	parseNonNegativeInt
} from './validation';

describe('validation utils', () => {
	it('getFormString trims string entries and ignores missing/file entries', () => {
		const fd = new FormData();
		fd.set('name', '  example.com  ');
		expect(getFormString(fd, 'name')).toBe('example.com');
		expect(getFormString(fd, 'missing')).toBe('');
	});

	it('escapeLike escapes %, _, and backslash', () => {
		expect(escapeLike('foo%bar_baz\\qux')).toBe('foo\\%bar\\_baz\\\\qux');
	});

	it('validates domains and list domains', () => {
		expect(isValidDomain('example.com')).toBe(true);
		expect(isValidDomain('sub.example.org')).toBe(true);
		expect(isValidDomain('cn')).toBe(false);
		expect(isValidDomain('bad domain.com')).toBe(false);
		expect(isValidDomain('a.1')).toBe(false);

		expect(isValidListDomain('cn')).toBe(true);
		expect(isValidListDomain('example.com')).toBe(true);
		expect(isValidListDomain('bad_domain')).toBe(false);
	});

	it('validates emails and local parts', () => {
		expect(isValidEmail('user@example.com')).toBe(true);
		expect(isValidEmail('bad-email')).toBe(false);
		expect(isValidEmail('user@domain.12')).toBe(false);

		expect(isValidLocalPart('john.doe+tag')).toBe(true);
		expect(isValidLocalPart('bad user')).toBe(false);
		expect(isValidLocalPart('a'.repeat(65))).toBe(false);
	});

	it('validates IPv4 addresses and CIDR subnets including octet bounds', () => {
		expect(isValidIpOrCidr('192.168.1.1')).toBe(true);
		expect(isValidIpOrCidr('10.0.0.0/8')).toBe(true);
		expect(isValidIpOrCidr('255.255.255.255/32')).toBe(true);
		expect(isValidIpOrCidr('256.0.0.1')).toBe(false);
		expect(isValidIpOrCidr('10.0.0.0/33')).toBe(false);
		expect(isValidIpOrCidr('not-an-ip')).toBe(false);
	});

	it('validates DNSBL patterns', () => {
		expect(isValidDnsblPattern('zen.spamhaus.org')).toBe(true);
		expect(isValidDnsblPattern('%.bad-host.net')).toBe(true);
		expect(isValidDnsblPattern('bad pattern!')).toBe(false);
	});

	it('parses non-negative safe integers safely', () => {
		expect(parseNonNegativeInt(null)).toBe(0);
		expect(parseNonNegativeInt('')).toBe(0);
		expect(parseNonNegativeInt(' 1024 ')).toBe(1024);
		expect(parseNonNegativeInt('-5')).toBeNull();
		expect(parseNonNegativeInt('12.5')).toBeNull();
		expect(parseNonNegativeInt('abc')).toBeNull();
		expect(parseNonNegativeInt('999999999999999999999')).toBeNull();
	});
});

