import { defineEnvVars } from '@sveltejs/kit/env';

export const variables = defineEnvVars({
	DB_HOST: { schema: (v) => v || 'postman_amogus_db' },
	DB_PORT: { schema: (v) => Number(v) || 3306 },
	DB_USER: { schema: (v) => v || 'mail_user' },
	DB_PASSWORD: { schema: (v) => v || 'mail_pass' },
	DB_NAME: { schema: (v) => v || 'mail' }
});

