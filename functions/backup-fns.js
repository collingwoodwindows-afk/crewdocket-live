// nightlyBackup — a full export of the CrewDocket database to Cloud Storage
// every night, so a bad delete, a bug or a bad deploy can be undone.
//
// Off until BACKUP_BUCKET is set. Setup (one time):
//   1. Create a bucket in the crewdocket project in the US multi-region (the
//      database lives in nam5),
//      e.g. gs://crewdocket-backups. Add a lifecycle rule: delete objects older
//      than 35 days (about a month of nightly copies).
//   2. Give the default compute service account (the one the functions run as)
//      the roles "Cloud Datastore Import Export Admin" on the project and
//      "Storage Object Admin" on the bucket.
//   3. Set BACKUP_BUCKET=crewdocket-backups and deploy this function.
// Restore one night: gcloud firestore import gs://crewdocket-backups/firestore/2026-11-09
// (into a new project or database first, to check it, before touching live data).
'use strict';

const { onSchedule } = require('firebase-functions/v2/scheduler');
const { defineString } = require('firebase-functions/params');
const logger = require('firebase-functions/logger');

const BACKUP_BUCKET = defineString('BACKUP_BUCKET', { default: '' });

exports.nightlyBackup = onSchedule({ schedule: '15 3 * * *', timeZone: 'America/Toronto', timeoutSeconds: 540, memory: '256MiB' }, async () => {
  const bucket = String(BACKUP_BUCKET.value() || '').replace(/^gs:\/\//, '').replace(/\/+$/, '');
  if (!/^[a-z0-9][a-z0-9._-]{1,220}[a-z0-9]$/.test(bucket)) { logger.info('nightlyBackup: no BACKUP_BUCKET set, skipped'); return; }
  const { v1 } = require('@google-cloud/firestore');
  const client = new v1.FirestoreAdminClient();
  const project = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT;
  const day = new Date().toISOString().slice(0, 10);
  const [op] = await client.exportDocuments({
    name: client.databasePath(project, '(default)'),
    outputUriPrefix: `gs://${bucket}/firestore/${day}`,
    collectionIds: [] // everything
  });
  logger.info('nightlyBackup: export started', { op: op.name, to: `gs://${bucket}/firestore/${day}` });
});
