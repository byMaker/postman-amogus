import { createHash, randomBytes } from 'node:crypto';

const CRYPT_ALPHABET = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const DEFAULT_ROUNDS = 5000;
const MAX_SALT_LENGTH = 16;

function generateSalt(length = MAX_SALT_LENGTH): string {
	const bytes = randomBytes(length);
	let salt = '';
	for (let i = 0; i < length; i++) {
		salt += CRYPT_ALPHABET[bytes[i] & 0x3f];
	}
	return salt;
}

function repeatToLength(source: Buffer, length: number): Buffer {
	const out = Buffer.allocUnsafe(length);
	for (let offset = 0; offset < length; offset += source.length) {
		source.copy(out, offset, 0, Math.min(source.length, length - offset));
	}
	return out;
}

function b64From24Bit(b2: number, b1: number, b0: number, chars: number): string {
	let w = (b2 << 16) | (b1 << 8) | b0;
	let out = '';
	for (let i = 0; i < chars; i++) {
		out += CRYPT_ALPHABET[w & 0x3f];
		w >>>= 6;
	}
	return out;
}

/**
 * Generates a POSIX / Dovecot compatible SHA-512 crypt hash ($6$<salt>$<hash>)
 * using Node's built-in node:crypto module with zero external dependencies.
 */
export function sha512Crypt(password: string, providedSalt?: string): string {
	const key = Buffer.from(password, 'utf8');
	const rawSalt = (providedSalt ?? generateSalt()).slice(0, MAX_SALT_LENGTH);
	if (rawSalt.length === 0 || !/^[./0-9A-Za-z]+$/.test(rawSalt)) {
		throw new Error('Invalid salt characters for SHA-512 crypt');
	}
	const salt = Buffer.from(rawSalt, 'utf8');
	const keyLen = key.length;
	const saltLen = salt.length;

	// Step 1-8: Digest B = SHA-512(key + salt + key)
	const digestB = createHash('sha512').update(key).update(salt).update(key).digest();

	// Step 1-12: Digest A
	const hashA = createHash('sha512').update(key).update(salt);
	hashA.update(repeatToLength(digestB, keyLen));
	for (let i = keyLen; i > 0; i >>>= 1) {
		hashA.update((i & 1) !== 0 ? digestB : key);
	}
	let digestC = hashA.digest();

	// Step 13-16: Byte sequence P
	const hashDP = createHash('sha512');
	for (let i = 0; i < keyLen; i++) {
		hashDP.update(key);
	}
	const seqP = repeatToLength(hashDP.digest(), keyLen);

	// Step 17-20: Byte sequence S
	const hashDS = createHash('sha512');
	const dsRepeats = 16 + digestC[0];
	for (let i = 0; i < dsRepeats; i++) {
		hashDS.update(salt);
	}
	const seqS = repeatToLength(hashDS.digest(), saltLen);

	// Step 21: 5000 stretching rounds
	for (let round = 0; round < DEFAULT_ROUNDS; round++) {
		const h = createHash('sha512');
		h.update((round & 1) !== 0 ? seqP : digestC);
		if (round % 3 !== 0) {
			h.update(seqS);
		}
		if (round % 7 !== 0) {
			h.update(seqP);
		}
		h.update((round & 1) !== 0 ? digestC : seqP);
		digestC = h.digest();
	}

	// Step 22: Special base64 encoding
	const encoded =
		b64From24Bit(digestC[0], digestC[21], digestC[42], 4) +
		b64From24Bit(digestC[22], digestC[43], digestC[1], 4) +
		b64From24Bit(digestC[44], digestC[2], digestC[23], 4) +
		b64From24Bit(digestC[3], digestC[24], digestC[45], 4) +
		b64From24Bit(digestC[25], digestC[46], digestC[4], 4) +
		b64From24Bit(digestC[47], digestC[5], digestC[26], 4) +
		b64From24Bit(digestC[6], digestC[27], digestC[48], 4) +
		b64From24Bit(digestC[28], digestC[49], digestC[7], 4) +
		b64From24Bit(digestC[50], digestC[8], digestC[29], 4) +
		b64From24Bit(digestC[9], digestC[30], digestC[51], 4) +
		b64From24Bit(digestC[31], digestC[52], digestC[10], 4) +
		b64From24Bit(digestC[53], digestC[11], digestC[32], 4) +
		b64From24Bit(digestC[12], digestC[33], digestC[54], 4) +
		b64From24Bit(digestC[34], digestC[55], digestC[13], 4) +
		b64From24Bit(digestC[56], digestC[14], digestC[35], 4) +
		b64From24Bit(digestC[15], digestC[36], digestC[57], 4) +
		b64From24Bit(digestC[37], digestC[58], digestC[16], 4) +
		b64From24Bit(digestC[59], digestC[17], digestC[38], 4) +
		b64From24Bit(digestC[18], digestC[39], digestC[60], 4) +
		b64From24Bit(digestC[40], digestC[61], digestC[19], 4) +
		b64From24Bit(digestC[62], digestC[20], digestC[41], 4) +
		b64From24Bit(0, 0, digestC[63], 2);

	return `$6$${rawSalt}$${encoded}`;
}

