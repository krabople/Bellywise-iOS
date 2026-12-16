export interface DatabaseBundle {
 schema: 1;
 labels: Record<string, string>;
 aliases: Record<string, string[]>;
 preferredAliases?: Record<string, string>;
 /** Generic native food phrase -> original English descriptors, including modifiers. */
 queries?: Record<string, string[]>;
}
export interface PackedDatabaseBundle { schema: 1; gzip: string }
