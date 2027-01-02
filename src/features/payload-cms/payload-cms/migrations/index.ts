import * as migration_20261031_090000_clear_payload_jobs_preferences from './20261031_090000_clear_payload_jobs_preferences';
import * as migration_20261031_090100_migrate_legacy_hoefe from './20261031_090100_migrate_legacy_hoefe';
import * as migration_20261031_090200_localize_form_placeholders from './20261031_090200_localize_form_placeholders';
import * as migration_20261031_090300_group_file_download_files from './20261031_090300_group_file_download_files';
import * as migration_20261031_090400_backfill_bill_payments from './20261031_090400_backfill_bill_payments';
import * as migration_20261102_090000_localize_form_version_placeholders from './20261102_090000_localize_form_version_placeholders';
import * as migration_20261103_090000_announcement_channel_internal_name from './20261103_090000_announcement_channel_internal_name';
import * as migration_20261103_120000_bill_payments_point_to_bills from './20261103_120000_bill_payments_point_to_bills';
import * as migration_20261107_120000_store_publishing_status from './20261107_120000_store_publishing_status';
import * as migration_20261215_090000_localize_form_redirect_url from './20261215_090000_localize_form_redirect_url';
import * as migration_20261228_120000_single_form_title from './20261228_120000_single_form_title';
import * as migration_20261228_160000_single_form_title_again from './20261228_160000_single_form_title_again';
import * as migration_20261228_180000_first_place_versions from './20261228_180000_first_place_versions';
import * as migration_20261229_120000_publish_story_entries from './20261229_120000_publish_story_entries';
import * as migration_20261230_120000_programme_blocks_are_provisional from './20261230_120000_programme_blocks_are_provisional';
import * as migration_20270101_110000_group_chat_of_programme_blocks from './20270101_110000_group_chat_of_programme_blocks';
import * as migration_20270102_090000_drop_published_status_indexes from './20270102_090000_drop_published_status_indexes';

export const migrations = [
  {
    up: migration_20261031_090000_clear_payload_jobs_preferences.up,
    down: migration_20261031_090000_clear_payload_jobs_preferences.down,
    name: '20261031_090000_clear_payload_jobs_preferences',
  },
  {
    up: migration_20261031_090100_migrate_legacy_hoefe.up,
    down: migration_20261031_090100_migrate_legacy_hoefe.down,
    name: '20261031_090100_migrate_legacy_hoefe',
  },
  {
    up: migration_20261031_090200_localize_form_placeholders.up,
    down: migration_20261031_090200_localize_form_placeholders.down,
    name: '20261031_090200_localize_form_placeholders',
  },
  {
    up: migration_20261031_090300_group_file_download_files.up,
    down: migration_20261031_090300_group_file_download_files.down,
    name: '20261031_090300_group_file_download_files',
  },
  {
    up: migration_20261031_090400_backfill_bill_payments.up,
    down: migration_20261031_090400_backfill_bill_payments.down,
    name: '20261031_090400_backfill_bill_payments',
  },
  {
    up: migration_20261102_090000_localize_form_version_placeholders.up,
    down: migration_20261102_090000_localize_form_version_placeholders.down,
    name: '20261102_090000_localize_form_version_placeholders',
  },
  {
    up: migration_20261103_090000_announcement_channel_internal_name.up,
    down: migration_20261103_090000_announcement_channel_internal_name.down,
    name: '20261103_090000_announcement_channel_internal_name',
  },
  {
    up: migration_20261103_120000_bill_payments_point_to_bills.up,
    down: migration_20261103_120000_bill_payments_point_to_bills.down,
    name: '20261103_120000_bill_payments_point_to_bills',
  },
  {
    up: migration_20261107_120000_store_publishing_status.up,
    down: migration_20261107_120000_store_publishing_status.down,
    name: '20261107_120000_store_publishing_status',
  },
  {
    up: migration_20261215_090000_localize_form_redirect_url.up,
    down: migration_20261215_090000_localize_form_redirect_url.down,
    name: '20261215_090000_localize_form_redirect_url',
  },
  {
    up: migration_20261228_120000_single_form_title.up,
    down: migration_20261228_120000_single_form_title.down,
    name: '20261228_120000_single_form_title',
  },
  {
    up: migration_20261228_160000_single_form_title_again.up,
    down: migration_20261228_160000_single_form_title_again.down,
    name: '20261228_160000_single_form_title_again',
  },
  {
    up: migration_20261228_180000_first_place_versions.up,
    down: migration_20261228_180000_first_place_versions.down,
    name: '20261228_180000_first_place_versions',
  },
  {
    up: migration_20261229_120000_publish_story_entries.up,
    down: migration_20261229_120000_publish_story_entries.down,
    name: '20261229_120000_publish_story_entries',
  },
  {
    up: migration_20261230_120000_programme_blocks_are_provisional.up,
    down: migration_20261230_120000_programme_blocks_are_provisional.down,
    name: '20261230_120000_programme_blocks_are_provisional',
  },
  {
    up: migration_20270101_110000_group_chat_of_programme_blocks.up,
    down: migration_20270101_110000_group_chat_of_programme_blocks.down,
    name: '20270101_110000_group_chat_of_programme_blocks',
  },
  {
    up: migration_20270102_090000_drop_published_status_indexes.up,
    down: migration_20270102_090000_drop_published_status_indexes.down,
    name: '20270102_090000_drop_published_status_indexes',
  },
];
