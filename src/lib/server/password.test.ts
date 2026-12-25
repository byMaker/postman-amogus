import { describe, it, expect } from 'vitest';
import { sha512Crypt } from './password';

describe('sha512Crypt', () => {
	it('matches the OpenSSL / POSIX crypt reference vector', () => {
		const hash = sha512Crypt('Hello world!', 'saltstring');
		expect(hash).toBe(
			'$6$saltstring$svn8UoSVapNtMuq1ukKS4tPQd8iKwSMHWjl/O817G3uBnIFNjnQJuesI68u4OTLiBFdcbYEdFCoEOfaS35inz1'
		);
	});

	it('truncates salts longer than 16 characters', () => {
		const longSaltHash = sha512Crypt('Hello world!', 'saltstringsaltstring');
		const truncatedSaltHash = sha512Crypt('Hello world!', 'saltstringsaltst');
		expect(longSaltHash).toBe(truncatedSaltHash);
		expect(longSaltHash.startsWith('$6$saltstringsaltst$')).toBe(true);
	});

	it('generates a random 16-char salt and valid 86-char digest', () => {
		const hashA = sha512Crypt('MySecretPassword!');
		const hashB = sha512Crypt('MySecretPassword!');

		expect(hashA).toMatch(/^\$6\$[./0-9A-Za-z]{16}\$[./0-9A-Za-z]{86}$/);
		expect(hashB).toMatch(/^\$6\$[./0-9A-Za-z]{16}\$[./0-9A-Za-z]{86}$/);
		expect(hashA).not.toBe(hashB);
	});
});

