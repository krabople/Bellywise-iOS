import { gunzipSync, strFromU8 } from 'fflate';
import { toByteArray } from 'base64-js';
import type { DatabaseBundle, PackedDatabaseBundle } from './databaseTypes';

/** Public reference data, compressed at build time. Never reads or writes a diary. */
export function unpackDatabase(data: PackedDatabaseBundle | DatabaseBundle): DatabaseBundle {
  if ('gzip' in data) return JSON.parse(strFromU8(gunzipSync(toByteArray(data.gzip)))) as DatabaseBundle;
  return data;
}
