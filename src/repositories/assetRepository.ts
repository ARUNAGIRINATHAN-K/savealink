import { SupabaseClient } from '@supabase/supabase-js';
import { AssetRecord, AssetType } from '../types';
import {
  formatSupabaseError,
  requireSupabaseClient,
  toEpochMs,
  toIsoString,
} from './repositoryUtils';

export interface AssetRow {
  id: string;
  bookmark_id: string | null;
  collection_id: string | null;
  bucket: string;
  storage_path: string;
  thumbnail_bucket: string | null;
  thumbnail_path: string | null;
  original_file_name: string;
  mime_type: string;
  file_size: number;
  width: number | null;
  height: number | null;
  asset_type: AssetType;
  created_at: string;
  updated_at: string;
}

export function getStoragePublicUrl(
  sb: SupabaseClient,
  bucket: string | null | undefined,
  path: string | null | undefined
): string | undefined {
  if (!bucket || !path) return undefined;
  const { data } = sb.storage.from(bucket).getPublicUrl(path);
  return data?.publicUrl;
}

export function mapAssetRow(row: AssetRow, sb?: SupabaseClient | null): AssetRecord {
  return {
    id: row.id,
    bookmarkId: row.bookmark_id,
    collectionId: row.collection_id,
    bucket: row.bucket,
    storagePath: row.storage_path,
    thumbnailBucket: row.thumbnail_bucket,
    thumbnailPath: row.thumbnail_path,
    originalFileName: row.original_file_name,
    mimeType: row.mime_type,
    fileSize: Number(row.file_size),
    width: row.width,
    height: row.height,
    assetType: row.asset_type,
    publicUrl: sb ? getStoragePublicUrl(sb, row.bucket, row.storage_path) : undefined,
    thumbnailUrl: sb
      ? getStoragePublicUrl(sb, row.thumbnail_bucket, row.thumbnail_path)
      : undefined,
    createdAt: toEpochMs(row.created_at),
    updatedAt: toEpochMs(row.updated_at),
  };
}

export async function listAssets(client?: SupabaseClient | null): Promise<AssetRecord[]> {
  const sb = requireSupabaseClient(client);
  const { data, error } = await sb
    .from('assets')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    throw formatSupabaseError(error, 'Failed to load asset metadata from cloud.');
  }

  return ((data ?? []) as AssetRow[]).map((row) => mapAssetRow(row, sb));
}

export async function getAssetById(
  id: string,
  client?: SupabaseClient | null
): Promise<AssetRecord | null> {
  const sb = requireSupabaseClient(client);
  const { data, error } = await sb.from('assets').select('*').eq('id', id).maybeSingle();
  if (error) {
    throw formatSupabaseError(error, 'Failed to fetch asset metadata.');
  }
  return data ? mapAssetRow(data as AssetRow, sb) : null;
}

export async function upsertAsset(
  asset: AssetRecord,
  client?: SupabaseClient | null
): Promise<AssetRecord> {
  const sb = requireSupabaseClient(client);
  const row: AssetRow = {
    id: asset.id,
    bookmark_id: asset.bookmarkId,
    collection_id: asset.collectionId,
    bucket: asset.bucket,
    storage_path: asset.storagePath,
    thumbnail_bucket: asset.thumbnailBucket ?? null,
    thumbnail_path: asset.thumbnailPath ?? null,
    original_file_name: asset.originalFileName,
    mime_type: asset.mimeType,
    file_size: asset.fileSize,
    width: asset.width,
    height: asset.height,
    asset_type: asset.assetType,
    created_at: toIsoString(asset.createdAt),
    updated_at: toIsoString(asset.updatedAt),
  };

  const { data, error } = await sb
    .from('assets')
    .upsert(row, { onConflict: 'id' })
    .select('*')
    .single();

  if (error || !data) {
    throw formatSupabaseError(error, 'Failed to save asset metadata.');
  }

  return mapAssetRow(data as AssetRow, sb);
}

export async function updateAssetBookmarkId(
  assetId: string,
  bookmarkId: string | null,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);
  const { error } = await sb
    .from('assets')
    .update({ bookmark_id: bookmarkId, updated_at: toIsoString(Date.now()) })
    .eq('id', assetId);

  if (error) {
    throw formatSupabaseError(error, 'Failed to associate asset with bookmark.');
  }
}

export async function deleteAssetRecord(
  assetId: string,
  client?: SupabaseClient | null
): Promise<void> {
  const sb = requireSupabaseClient(client);
  const { error } = await sb.from('assets').delete().eq('id', assetId);
  if (error) {
    throw formatSupabaseError(error, 'Failed to delete asset metadata.');
  }
}

