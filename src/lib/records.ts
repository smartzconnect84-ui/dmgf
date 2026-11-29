import {
  adminDeleteRecord,
  adminListRecords,
  adminSaveRecord,
  adminSetPublished,
  type PublishableTable,
  type RecordTable,
} from "@/lib/cms.functions";

/**
 * Data access for the record editors.
 *
 * Every read and write goes through the `dmgf-api` edge function, which
 * validates the payload and checks the caller's role against the module's
 * owners. Publish/unpublish is the same `is_active` flag the public pages
 * filter on, so a toggle is live on the next public refetch.
 */
export async function listRecords(table: RecordTable) {
  return adminListRecords({ data: { table } });
}

export async function saveRecord(table: RecordTable, row: Record<string, unknown>) {
  return adminSaveRecord({ data: { table, row } });
}

export async function deleteRecord(table: RecordTable, id: string) {
  return adminDeleteRecord({ data: { table, id } });
}

export async function setPublished(table: PublishableTable, id: string, published: boolean) {
  return adminSetPublished({ data: { table, id, published } });
}
