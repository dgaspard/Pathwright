import { ApiError } from './errors';

export interface Item {
  pk: string;
  sk: string;
  [attr: string]: unknown;
}

/** Minimal persistence port. DynamoStore is the real implementation; MemoryStore backs tests. */
export interface Store {
  put(item: Item, opts?: { ifNotExists?: boolean }): Promise<void>;
  get<T extends Item = Item>(pk: string, sk: string): Promise<T | undefined>;
  query<T extends Item = Item>(pk: string, skPrefix?: string): Promise<T[]>;
  delete(pk: string, sk: string): Promise<void>;
}

export class MemoryStore implements Store {
  private items = new Map<string, Item>();
  private key = (pk: string, sk: string) => `${pk}\u0000${sk}`;

  async put(item: Item, opts?: { ifNotExists?: boolean }): Promise<void> {
    const k = this.key(item.pk, item.sk);
    if (opts?.ifNotExists && this.items.has(k)) throw new ApiError('CONFLICT', 'Item already exists');
    this.items.set(k, structuredClone(item));
  }

  async get<T extends Item = Item>(pk: string, sk: string): Promise<T | undefined> {
    const v = this.items.get(this.key(pk, sk));
    return v ? (structuredClone(v) as T) : undefined;
  }

  async query<T extends Item = Item>(pk: string, skPrefix = ''): Promise<T[]> {
    return [...this.items.values()]
      .filter((i) => i.pk === pk && i.sk.startsWith(skPrefix))
      .sort((a, b) => a.sk.localeCompare(b.sk))
      .map((i) => structuredClone(i) as T);
  }

  async delete(pk: string, sk: string): Promise<void> {
    this.items.delete(this.key(pk, sk));
  }
}

/** Remove the key attributes before returning an item to API callers. */
export function toEntity<T>(item: Item): T {
  const { pk: _pk, sk: _sk, ...rest } = item;
  return rest as T;
}

export async function requireItem(store: Store, pk: string, sk: string, what: string): Promise<Item> {
  const item = await store.get(pk, sk);
  if (!item) throw new ApiError('NOT_FOUND', `${what} not found`);
  return item;
}
