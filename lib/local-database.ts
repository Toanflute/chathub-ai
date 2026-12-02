import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { readLocalJsonArray, writeLocalJsonArray } from "@/lib/local-json-store";

type Row = Record<string, unknown>;
type Query = Record<string, unknown>;
type ModelName =
  | "aiSettings" | "systemSetting" | "knowledgeGroup" | "document" | "documentChunk"
  | "workflow" | "contact" | "conversation" | "channelConnection" | "message"
  | "order" | "appointment" | "notification" | "appState";

const files: Record<ModelName, string> = {
  aiSettings: "ai-settings.json",
  systemSetting: "system-settings.json",
  knowledgeGroup: "knowledge-groups.json",
  document: "documents.json",
  documentChunk: "document-chunks.json",
  workflow: "workflows.json",
  contact: "contacts.json",
  conversation: "conversations.json",
  channelConnection: "channels.json",
  message: "messages.json",
  order: "orders.json",
  appointment: "appointments.json",
  notification: "notifications.json",
  appState: "app-state.json",
};

const uniqueFields: Partial<Record<ModelName, string[]>> = {
  systemSetting: ["key"],
  knowledgeGroup: ["name"],
  channelConnection: ["code"],
  order: ["code"],
};

const relations: Partial<Record<ModelName, Record<string, { model: ModelName; foreignKey: string; many?: boolean }>>> = {
  contact: {
    conversations: { model: "conversation", foreignKey: "contactId", many: true },
    orders: { model: "order", foreignKey: "contactId", many: true },
    appointments: { model: "appointment", foreignKey: "customerId", many: true },
  },
  conversation: {
    contact: { model: "contact", foreignKey: "contactId" },
    channelConnection: { model: "channelConnection", foreignKey: "channelConnectionId" },
    messages: { model: "message", foreignKey: "conversationId", many: true },
  },
  channelConnection: {
    conversations: { model: "conversation", foreignKey: "channelConnectionId", many: true },
  },
  message: { conversation: { model: "conversation", foreignKey: "conversationId" } },
  order: { contact: { model: "contact", foreignKey: "contactId" } },
  appointment: { customer: { model: "contact", foreignKey: "customerId" } },
  knowledgeGroup: { documents: { model: "document", foreignKey: "knowledgeGroupId", many: true } },
  document: {
    knowledgeGroup: { model: "knowledgeGroup", foreignKey: "knowledgeGroupId" },
    chunks: { model: "documentChunk", foreignKey: "documentId", many: true },
  },
  documentChunk: { document: { model: "document", foreignKey: "documentId" } },
};

const dateFields = new Set([
  "createdAt", "updatedAt", "placedAt", "startsAt", "endsAt", "connectedAt",
  "lastReadAt", "archivedAt",
]);

function revive(value: unknown, key = ""): unknown {
  if (Array.isArray(value)) return value.map((item) => revive(item));
  if (value && typeof value === "object" && !(value instanceof Date)) {
    return Object.fromEntries(Object.entries(value).map(([childKey, child]) => [childKey, revive(child, childKey)]));
  }
  if (typeof value === "string" && dateFields.has(key) && Number.isFinite(Date.parse(value))) return new Date(value);
  return value;
}

function sameValue(left: unknown, right: unknown) {
  if (left instanceof Date || right instanceof Date) {
    const leftTime = left instanceof Date ? left.getTime() : Date.parse(String(left));
    const rightTime = right instanceof Date ? right.getTime() : Date.parse(String(right));
    return leftTime === rightTime;
  }
  return left === right;
}

function scalarMatches(value: unknown, condition: unknown): boolean {
  if (!condition || typeof condition !== "object" || condition instanceof Date || Array.isArray(condition)) {
    return sameValue(value, condition);
  }
  const operators = condition as Row;
  if ("equals" in operators && !sameValue(value, operators.equals)) return false;
  if ("in" in operators && Array.isArray(operators.in) && !operators.in.some((item) => sameValue(value, item))) return false;
  if ("notIn" in operators && Array.isArray(operators.notIn) && operators.notIn.some((item) => sameValue(value, item))) return false;
  if ("not" in operators && scalarMatches(value, operators.not)) return false;
  if ("contains" in operators) {
    const haystack = String(value ?? "");
    const needle = String(operators.contains ?? "");
    const insensitive = operators.mode === "insensitive";
    if (!(insensitive ? haystack.toLocaleLowerCase().includes(needle.toLocaleLowerCase()) : haystack.includes(needle))) return false;
  }
  if ("startsWith" in operators && !String(value ?? "").startsWith(String(operators.startsWith))) return false;
  if ("endsWith" in operators && !String(value ?? "").endsWith(String(operators.endsWith))) return false;
  const compare = (item: unknown): number | string => item instanceof Date
    ? item.getTime()
    : typeof item === "number"
      ? item
      : typeof item === "string" && Number.isFinite(Date.parse(item))
        ? Date.parse(item)
        : String(item ?? "");
  const left = compare(value);
  if ("lt" in operators && !(left < compare(operators.lt))) return false;
  if ("lte" in operators && !(left <= compare(operators.lte))) return false;
  if ("gt" in operators && !(left > compare(operators.gt))) return false;
  if ("gte" in operators && !(left >= compare(operators.gte))) return false;
  if (Object.keys(operators).some((key) => !["equals", "in", "notIn", "not", "contains", "startsWith", "endsWith", "mode", "lt", "lte", "gt", "gte"].includes(key))) {
    return Object.entries(operators).every(([key, nested]) => {
      if (["equals", "in", "notIn", "not", "contains", "startsWith", "endsWith", "mode", "lt", "lte", "gt", "gte"].includes(key)) return true;
      return scalarMatches((value as Row | null)?.[key], nested);
    });
  }
  return true;
}

function makeDefault(model: ModelName, data: Row): Row {
  const now = new Date();
  const defaults: Partial<Record<ModelName, Row>> = {
    aiSettings: { id: randomUUID(), provider: "openai", baseUrl: null, modelName: "gpt-4o-mini", embeddingModel: "text-embedding-3-small", isEnabled: false },
    systemSetting: { value: null, secretEncrypted: null },
    knowledgeGroup: { id: randomUUID(), description: null },
    document: { id: randomUUID(), sourceUrl: null, sourceType: "website", status: "active", metadata: null },
    documentChunk: { id: randomUUID(), embedding: null, metadata: null },
    workflow: { id: randomUUID(), description: null, isActive: false },
    contact: {
      id: randomUUID(), avatar: "bg-slate-100 text-slate-700", email: null, phone: null, orderNumber: null,
      channel: "Chat Plugin", balance: 0, address: "", connected: true, tag: "Khách hàng",
      assignee: "Chưa gán", activity: 0, notes: [],
    },
    conversation: {
      id: randomUUID(), visitorId: null, channel: "WEB_CHAT", status: "open", contactId: null,
      channelConnectionId: null, assignee: null, lastReadAt: null, archivedAt: null, metadata: null,
    },
    channelConnection: {
      id: randomUUID(), status: "needs_config", enabled: true, groupSync: false, groups: [],
      credentialsEncrypted: null, externalAccountId: null, connectedAt: null, lastError: null,
    },
    message: { id: randomUUID(), metadata: null },
    order: {
      id: randomUUID(), quantity: 1, workflow: "Workflow bán tự động", currency: "Credits", status: "pending",
      note: "", deliveryType: "Nội dung dùng chung", contactId: null,
    },
    appointment: { id: randomUUID(), durationMinutes: 60, assignedTo: "Ai cũng được", status: "pending", note: "", customerId: null },
    notification: { id: randomUUID(), title: "Kênh mất kết nối", isRead: false },
    appState: {},
  };
  const value = { ...defaults[model], ...data };
  if (model !== "systemSetting" && model !== "appState") value.createdAt ??= now;
  if (model !== "appState") value.updatedAt ??= now;
  return value;
}

class LocalDatabaseError extends Error {
  constructor(message: string, readonly code: string) {
    super(message);
    this.name = "LocalDatabaseError";
  }
}

class Session {
  readonly cache = new Map<ModelName, Row[]>();
  readonly dirty = new Set<ModelName>();

  async rows(model: ModelName) {
    let rows = this.cache.get(model);
    if (!rows) {
      rows = (await readLocalJsonArray<Row>(files[model])).map((row) => revive(row) as Row);
      this.cache.set(model, rows);
    }
    return rows;
  }

  async flush() {
    for (const model of this.dirty) {
      await writeLocalJsonArray(files[model], this.cache.get(model) ?? []);
    }
  }
}

function orderRows(rows: Row[], orderBy: unknown) {
  const specs = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
  return [...rows].sort((a, b) => {
    for (const spec of specs) {
      if (!spec || typeof spec !== "object") continue;
      for (const [field, direction] of Object.entries(spec as Row)) {
        const left = a[field];
        const right = b[field];
        const leftValue = left instanceof Date ? left.getTime() : left;
        const rightValue = right instanceof Date ? right.getTime() : right;
        if (sameValue(leftValue, rightValue)) continue;
        const result = leftValue == null ? -1 : rightValue == null ? 1 : leftValue < rightValue ? -1 : 1;
        return direction === "desc" ? -result : result;
      }
    }
    return 0;
  });
}

async function relationRows(session: Session, model: ModelName, row: Row, name: string) {
  const relation = relations[model]?.[name];
  if (!relation) return undefined;
  const foreignValue = relation.foreignKey === "contactId" && model === "contact" ? row.id
    : relation.foreignKey === "conversationId" && model === "conversation" ? row.id
      : relation.foreignKey === "channelConnectionId" && model === "channelConnection" ? row.id
        : relation.foreignKey === "customerId" && model === "contact" ? row.id
          : relation.foreignKey === "knowledgeGroupId" && model === "knowledgeGroup" ? row.id
            : relation.foreignKey === "documentId" && model === "document" ? row.id
              : row[relation.foreignKey];
  const records = (await session.rows(relation.model)).filter((candidate) =>
    relation.many ? sameValue(candidate[relation.foreignKey], foreignValue) : sameValue(candidate.id, foreignValue),
  );
  return relation.many ? records : records[0] ?? null;
}

async function matchesWhere(session: Session, model: ModelName, row: Row, where: unknown): Promise<boolean> {
  if (!where || typeof where !== "object") return true;
  for (const [field, condition] of Object.entries(where as Row)) {
    if (field === "AND") {
      const conditions = Array.isArray(condition) ? condition : [condition];
      if (!(await Promise.all(conditions.map((item) => matchesWhere(session, model, row, item)))).every(Boolean)) return false;
      continue;
    }
    if (field === "OR") {
      const conditions = Array.isArray(condition) ? condition : [condition];
      if (!(await Promise.all(conditions.map((item) => matchesWhere(session, model, row, item)))).some(Boolean)) return false;
      continue;
    }
    if (field === "NOT") {
      const conditions = Array.isArray(condition) ? condition : [condition];
      if ((await Promise.all(conditions.map((item) => matchesWhere(session, model, row, item)))).some(Boolean)) return false;
      continue;
    }
    const relation = relations[model]?.[field];
    if (relation) {
      const related = await relationRows(session, model, row, field);
      if (relation.many) {
        const records = (related as Row[] | undefined) ?? [];
        if (!records.some((item) => matchesWhere(session, relation.model, item, condition))) return false;
      } else if (related === null || related === undefined) {
        if (condition !== null && !(condition && typeof condition === "object" && "is" in condition && condition.is === null)) return false;
      } else {
        const nested = condition && typeof condition === "object" && "is" in (condition as Row) ? (condition as Row).is : condition;
        if (!(await matchesWhere(session, relation.model, related as Row, nested))) return false;
      }
      continue;
    }
    if (!scalarMatches(row[field], condition)) return false;
  }
  return true;
}

async function project(session: Session, model: ModelName, row: Row, args: Query = {}): Promise<Row> {
  const select = args.select && typeof args.select === "object" ? args.select as Row : null;
  const include = args.include && typeof args.include === "object" ? args.include as Row : null;
  const output: Row = select
    ? Object.fromEntries(Object.entries(select).filter(([, enabled]) => enabled === true).map(([key]) => [key, row[key]]))
    : { ...row };

  for (const [name, specification] of Object.entries(include ?? select ?? {})) {
    if (!specification || (name !== "_count" && !relations[model]?.[name])) continue;
    if (name === "_count") {
      const countOptions = specification as Query;
      const selectedCounts = (countOptions.select ?? {}) as Row;
      const counts: Row = {};
      for (const [relationName, enabled] of Object.entries(selectedCounts)) {
        if (!enabled) continue;
        const related = await relationRows(session, model, row, relationName);
        counts[relationName] = Array.isArray(related) ? related.length : related ? 1 : 0;
      }
      output._count = counts;
      continue;
    }
    const relation = relations[model]![name];
    const query = specification === true ? {} : specification as Query;
    const related = await relationRows(session, model, row, name);
    const records = (Array.isArray(related) ? related : related ? [related] : []) as Row[];
    let matches: Row[] = [];
    for (const candidate of records) {
      if (await matchesWhere(session, relation.model, candidate, query.where)) matches.push(candidate);
    }
    matches = orderRows(matches, query.orderBy);
    if (typeof query.take === "number") matches = matches.slice(0, query.take);
    const projected = await Promise.all(matches.map((candidate) => project(session, relation.model, candidate, query)));
    output[name] = relation.many ? projected : projected[0] ?? null;
  }
  return output;
}

function applyData(row: Row, data: Row) {
  const next = { ...row };
  for (const [field, value] of Object.entries(data)) {
    if (value && typeof value === "object" && !(value instanceof Date) && !Array.isArray(value)) {
      const operation = value as Row;
      if ("increment" in operation) next[field] = Number(next[field] ?? 0) + Number(operation.increment);
      else if ("decrement" in operation) next[field] = Number(next[field] ?? 0) - Number(operation.decrement);
      else if ("set" in operation) next[field] = operation.set;
      else if ("push" in operation) next[field] = [...(Array.isArray(next[field]) ? next[field] as unknown[] : []), operation.push];
      else next[field] = value;
    } else {
      next[field] = value;
    }
  }
  next.updatedAt ??= new Date();
  if (!("updatedAt" in data)) next.updatedAt = new Date();
  return next;
}

function assertUnique(model: ModelName, candidate: Row, rows: Row[], ignored?: Row) {
  for (const field of uniqueFields[model] ?? []) {
    if (rows.some((row) => row !== ignored && sameValue(row[field], candidate[field]))) {
      throw new LocalDatabaseError(`Unique constraint failed on ${model}.${field}`, "P2002");
    }
  }
  if (model === "documentChunk" && rows.some((row) =>
    row !== ignored && sameValue(row.documentId, candidate.documentId) && sameValue(row.chunkIndex, candidate.chunkIndex),
  )) {
    throw new LocalDatabaseError("Unique constraint failed on documentChunk.documentId_chunkIndex", "P2002");
  }
  if (candidate.id != null && rows.some((row) => row !== ignored && row.id === candidate.id)) {
    throw new LocalDatabaseError(`Unique constraint failed on ${model}.id`, "P2002");
  }
}

async function executeModel(session: Session, model: ModelName, method: string, args: Query = {}): Promise<unknown> {
  const rows = await session.rows(model);
  const where = args.where;
  if (method === "findMany" || method === "findFirst" || method === "findUnique" || method === "count" || method === "groupBy") {
    let matching: Row[] = [];
    for (const row of rows) if (await matchesWhere(session, model, row, where)) matching.push(row);
    if (method === "count") return matching.length;
    if (method === "groupBy") {
      const fields = Array.isArray(args.by) ? args.by as string[] : [];
      const groups = new Map<string, Row>();
      for (const row of matching) {
        const values = Object.fromEntries(fields.map((field) => [field, row[field]]));
        const key = JSON.stringify(values);
        const group = groups.get(key) ?? { ...values, _count: { _all: 0 } };
        (group._count as Row)._all = Number((group._count as Row)._all) + 1;
        groups.set(key, group);
      }
      return [...groups.values()];
    }
    matching = orderRows(matching, args.orderBy);
    if (method === "findFirst") matching = matching.slice(0, 1);
    if (method === "findUnique") matching = matching.slice(0, 1);
    if (typeof args.skip === "number") matching = matching.slice(args.skip);
    if (typeof args.take === "number") matching = args.take < 0 ? matching.slice(args.take) : matching.slice(0, args.take);
    const output = await Promise.all(matching.map((row) => project(session, model, row, args)));
    return method === "findMany" ? output : output[0] ?? null;
  }

  if (method === "create") {
    const data = args.data as Row;
    const row = makeDefault(model, data);
    assertUnique(model, row, rows);
    rows.push(row);
    session.dirty.add(model);
    return project(session, model, row, args);
  }
  if (method === "createMany") {
    const data = Array.isArray(args.data) ? args.data as Row[] : [];
    let count = 0;
    for (const item of data) {
      const row = makeDefault(model, item);
      try {
        assertUnique(model, row, rows);
      } catch (error) {
        if (args.skipDuplicates === true && error instanceof LocalDatabaseError && error.code === "P2002") continue;
        throw error;
      }
      rows.push(row);
      count += 1;
    }
    if (count) session.dirty.add(model);
    return { count };
  }
  if (method === "update" || method === "updateMany") {
    const matches: number[] = [];
    for (let index = 0; index < rows.length; index += 1) {
      if (await matchesWhere(session, model, rows[index], where)) matches.push(index);
    }
    if (method === "update" && !matches.length) throw new LocalDatabaseError(`Record not found in ${model}`, "P2025");
    for (const index of method === "update" ? matches.slice(0, 1) : matches) rows[index] = applyData(rows[index], args.data as Row);
    if (matches.length) session.dirty.add(model);
    if (method === "updateMany") return { count: matches.length };
    return project(session, model, rows[matches[0]], args);
  }
  if (method === "upsert") {
    const index = rows.findIndex((row) => Object.entries(where as Row).every(([key, value]) => sameValue(row[key], value)));
    if (index >= 0) {
      rows[index] = applyData(rows[index], args.update as Row);
      session.dirty.add(model);
      return project(session, model, rows[index], args);
    }
    const row = makeDefault(model, args.create as Row);
    assertUnique(model, row, rows);
    rows.push(row);
    session.dirty.add(model);
    return project(session, model, row, args);
  }
  if (method === "delete" || method === "deleteMany") {
    const matching: Row[] = [];
    for (const row of rows) if (await matchesWhere(session, model, row, where)) matching.push(row);
    if (method === "delete" && !matching.length) throw new LocalDatabaseError(`Record not found in ${model}`, "P2025");
    const deleted = method === "delete" ? matching.slice(0, 1) : matching;
    if (!deleted.length) return method === "deleteMany" ? { count: 0 } : null;
    const ids = new Set(deleted.map((row) => row.id));
    session.cache.set(model, rows.filter((row) => !ids.has(row.id)));
    session.dirty.add(model);
    if (model === "contact") {
      for (const relatedModel of ["conversation", "order", "appointment"] as const) {
        const key = relatedModel === "appointment" ? "customerId" : "contactId";
        const relatedRows = await session.rows(relatedModel);
        const updated = relatedRows.map((row) => ids.has(row[key] as string) ? { ...row, [key]: null } : row);
        if (updated.some((row, index) => row !== relatedRows[index])) {
          session.cache.set(relatedModel, updated);
          session.dirty.add(relatedModel);
        }
      }
    } else if (model === "conversation") {
      const relatedRows = await session.rows("message");
      const updated = relatedRows.filter((row) => !ids.has(row.conversationId as string));
      if (updated.length !== relatedRows.length) {
        session.cache.set("message", updated);
        session.dirty.add("message");
      }
    } else if (model === "channelConnection") {
      const relatedRows = await session.rows("conversation");
      const updated = relatedRows.map((row) => ids.has(row.channelConnectionId as string) ? { ...row, channelConnectionId: null } : row);
      if (updated.some((row, index) => row !== relatedRows[index])) {
        session.cache.set("conversation", updated);
        session.dirty.add("conversation");
      }
    } else if (model === "knowledgeGroup") {
      const docs = await session.rows("document");
      const docsToDelete = docs.filter((row) => ids.has(row.knowledgeGroupId as string));
      session.cache.set("document", docs.filter((row) => !ids.has(row.knowledgeGroupId as string)));
      session.dirty.add("document");
      const chunks = await session.rows("documentChunk");
      const docIds = new Set(docsToDelete.map((row) => row.id));
      session.cache.set("documentChunk", chunks.filter((row) => !docIds.has(row.documentId)));
      session.dirty.add("documentChunk");
    } else if (model === "document") {
      const chunks = await session.rows("documentChunk");
      session.cache.set("documentChunk", chunks.filter((row) => !ids.has(row.documentId)));
      session.dirty.add("documentChunk");
    }
    return method === "deleteMany" ? { count: deleted.length } : deleted[0];
  }
  throw new Error(`Local JSON storage does not support ${model}.${method}.`);
}

let operationQueue: Promise<void> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const result = operationQueue.then(operation);
  operationQueue = result.then(() => undefined, () => undefined);
  return result;
}

function createLocalClient(session?: Session) {
  const client: Record<string, unknown> = {};
  const modelNames = Object.keys(files) as ModelName[];
  for (const model of modelNames) {
    const delegate: Record<string, (...args: Query[]) => Promise<unknown>> = {};
    for (const method of ["findMany", "findFirst", "findUnique", "count", "groupBy", "create", "createMany", "update", "updateMany", "upsert", "delete", "deleteMany"]) {
      delegate[method] = (args = {}) => {
        const run = async (activeSession: Session) => executeModel(activeSession, model, method, args);
        if (session) return run(session);
        return enqueue(async () => {
          const activeSession = new Session();
          const result = await run(activeSession);
          await activeSession.flush();
          return result;
        });
      };
    }
    client[model] = delegate;
  }

  client.$transaction = async (operation: unknown, _options?: unknown) => {
    if (Array.isArray(operation)) return Promise.all(operation);
    if (typeof operation !== "function") throw new Error("Invalid local transaction.");
    if (session) return (operation as (tx: unknown) => Promise<unknown>)(client);
    return enqueue(async () => {
      const activeSession = new Session();
      const result = await (operation as (tx: unknown) => Promise<unknown>)(createLocalClient(activeSession));
      await activeSession.flush();
      return result;
    });
  };
  return client;
}

export async function initializeLocalDatabase() {
  const session = new Session();
  await Promise.all((Object.keys(files) as ModelName[]).map((model) => session.rows(model)));
}

export const prisma = createLocalClient() as unknown as PrismaClient;
