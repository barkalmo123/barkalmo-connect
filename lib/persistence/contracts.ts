/**
 * Persistence boundary contracts for Connect's future server-side adapters.
 *
 * No Supabase client, credentials, SQL connection, or schema mutation is
 * configured here. Concrete implementations must be reviewed against the
 * dedicated connect schema and the verified Central Account contract.
 */
export interface SqlStatement {
  /** Parameterized SQL only. Values must never be interpolated into text. */
  text: string;
  values: readonly unknown[];
}

export interface QueryResult<Row> {
  rows: readonly Row[];
  rowCount: number;
}

export interface ConnectTransaction {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    statement: SqlStatement
  ): Promise<QueryResult<Row>>;
}

export interface ConnectDatabase {
  query<Row extends Record<string, unknown> = Record<string, unknown>>(
    statement: SqlStatement
  ): Promise<QueryResult<Row>>;

  /** Must commit all work or roll back all work as one atomic unit. */
  transaction<T>(work: (tx: ConnectTransaction) => Promise<T>): Promise<T>;
}

export interface CentralSubjectMapping {
  /** Stable subject from the validated Barkalmo Central Account issuer. */
  centralSubject: string;
  /** Connect-owned UUID; never reuse a Shop profile or Auth user ID implicitly. */
  connectUserId: string;
  createdAt: string;
}

export interface CentralSubjectRepository {
  findByCentralSubject(centralSubject: string): Promise<CentralSubjectMapping | null>;
  createForVerifiedSubject(input: {
    centralSubject: string;
    connectUserId: string;
    createdAt: string;
  }): Promise<CentralSubjectMapping>;
}

/**
 * Dependencies shared by transaction-aware repositories. Actor identity must
 * be derived from a validated server session before reaching this boundary.
 */
export interface ConnectPersistenceContext {
  database: ConnectDatabase;
  subjects: CentralSubjectRepository;
}

export class PersistenceNotConfiguredError extends Error {
  readonly code = "PERSISTENCE_NOT_CONFIGURED";
  constructor() {
    super("Connect persistent storage has not been configured");
    this.name = "PersistenceNotConfiguredError";
  }
}

export function assertConnectSchemaName(schema: string): "connect" {
  if (schema !== "connect") {
    throw new TypeError("Connect persistence may access only the connect schema");
  }
  return "connect";
}
