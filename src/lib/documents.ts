import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { supabase, DOCUMENT_BUCKET } from './supabase';
import { uuid } from './id';
import type { DocCategory } from '../store/types';

export interface PickedFile {
  uri: string;
  mime: string;
  name: string;
}

export async function scanWithCamera(): Promise<PickedFile | null | 'denied'> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return 'denied';
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, mime: a.mimeType ?? 'image/jpeg', name: a.fileName ?? 'scan.jpg' };
}

export async function pickImage(): Promise<PickedFile | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, mime: a.mimeType ?? 'image/jpeg', name: a.fileName ?? 'image.jpg' };
}

export async function pickPdf(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets[0]) return null;
  const a = res.assets[0];
  return { uri: a.uri, mime: a.mimeType ?? 'application/pdf', name: a.name };
}

const ext = (mime: string) => (mime.includes('pdf') ? 'pdf' : mime.includes('png') ? 'png' : 'jpg');

/** Copies the picked file into the app's private sandbox (not readable by other apps). */
export async function storeLocally(file: PickedFile): Promise<string> {
  const dir = `${FileSystem.documentDirectory}vault/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const dest = `${dir}${uuid()}.${ext(file.mime)}`;
  await FileSystem.copyAsync({ from: file.uri, to: dest });
  return dest;
}

/** Uploads to the private Supabase bucket under the user's own folder (enforced by storage RLS). */
export async function uploadToCloud(userId: string, docId: string, localUri: string, mime: string): Promise<string> {
  if (!supabase) throw new Error('cloud_disabled');
  const path = `${userId}/${docId}.${ext(mime)}`;
  const base64 = await FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.Base64 });
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const { error } = await supabase.storage.from(DOCUMENT_BUCKET).upload(path, bytes, { contentType: mime, upsert: true });
  if (error) throw error;
  return path;
}

/** Short-lived signed URL — private files are never exposed through public URLs. */
export async function signedUrl(path: string): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.storage.from(DOCUMENT_BUCKET).createSignedUrl(path, 120);
  return data?.signedUrl ?? null;
}

export interface ExtractedFields {
  title: string | null;
  category: DocCategory | null;
  issue_date: string | null;
  expiry_date: string | null;
  purchase_date: string | null;
  warranty_until: string | null;
  amount: number | null;
  currency: string | null;
  merchant: string | null;
  text: string | null;
}

/**
 * OCR + field extraction through the secure backend (Supabase Edge Function).
 * Only called after the user has given explicit consent. The backend is
 * instructed to return null for anything not printed on the document.
 */
export async function extractWithAI(localUri: string, mime: string, language: string): Promise<ExtractedFields> {
  if (!supabase) throw new Error('cloud_disabled');
  if (mime.includes('pdf')) throw new Error('pdf_not_supported');
  const base64 = await FileSystem.readAsStringAsync(localUri, { encoding: FileSystem.EncodingType.Base64 });
  const { data, error } = await supabase.functions.invoke('ai-assistant', {
    body: { mode: 'extract', image_base64: base64, mime, language },
  });
  if (error) throw error;
  return data as ExtractedFields;
}
