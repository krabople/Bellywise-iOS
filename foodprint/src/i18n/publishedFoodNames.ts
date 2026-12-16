import names from './publishedFoodNames.json';
import {normalizeDatabaseName} from './database';
const index=new Map(Object.entries(names).map(([name,published])=>[normalizeDatabaseName(name),published]));
/** Never manufacture a translated commercial name from an English guide entry. */
export function publishedFoodName(name:string):string|undefined{return index.get(normalizeDatabaseName(name));}
