import path from 'node:path';

import packageJson from '../package.json' with { type: 'json' };

export const rajioDescription = packageJson.description;
export const rajioVersion = packageJson.version;
export const bundledSkillDir = path.resolve(import.meta.dirname, '../skills/rajio');
