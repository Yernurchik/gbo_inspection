import 'server-only';
import { resolve, join } from 'node:path';
export const dataDirectory = resolve(process.env.DATA_DIR || join(process.cwd(), 'data'));
export const uploadsDirectory = join(dataDirectory, 'uploads');
