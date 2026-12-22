// @vitest-environment node

import { beforeEach, describe, expect, test } from "vitest";

import type { KosuDatabase } from "../../../app/db/client";
import type { DatabaseConnection } from "../../../app/db/client";
import {
  createImportJob,
  listImportJobs,
} from "../../../app/db/repositories/import-jobs";
import { createTestDatabase } from "../../db/helpers";

let db: KosuDatabase;
let connection: DatabaseConnection;

beforeEach(() => {
  connection = createTestDatabase();
  db = connection.db;
});

afterEach(() => {
  connection.sqlite.close();
});

describe("import jobs repository", () => {
  test("creates and lists an import job", () => {
    createImportJob(db, {
      importType: "members",
      status: "previewed",
      fileName: "members.csv",
      totalRows: 10,
      validRows: 10,
      invalidRows: 0,
    });

    expect(listImportJobs(db)).toMatchObject([
      { fileName: "members.csv", status: "previewed", validRows: 10 },
    ]);
  });
});
