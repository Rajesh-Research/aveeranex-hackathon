import { put } from '@vercel/blob';

export function isVercelBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN && process.env.BLOB_READ_WRITE_TOKEN.trim());
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'application/pdf': 'pdf',
  'application/vnd.ms-powerpoint': 'ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};

function sanitizePathSegment(seg: string): string {
  return (seg || 'default')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'asset';
}

export async function uploadBufferToVercelBlob(
  buffer: Buffer,
  pathname: string,
  contentType?: string
): Promise<string | null> {
  if (!isVercelBlobConfigured() || !buffer || buffer.length === 0) return null;
  try {
    const blob = await put(pathname, buffer, {
      access: 'public',
      addRandomSuffix: true,
      ...(contentType ? { contentType } : {}),
    });
    return blob.url || null;
  } catch (err) {
    console.error('Vercel Blob upload error:', err);
    return null;
  }
}

export async function offloadDataUrlToVercelBlob(
  value: string | undefined | null,
  folderPrefix: string,
  filePrefix: string = 'asset'
): Promise<string | undefined> {
  if (!value || typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!trimmed.startsWith('data:') || !isVercelBlobConfigured()) {
    return trimmed;
  }

  const match = trimmed.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return trimmed;
  const mime = match[1].toLowerCase();
  const base64Body = match[2];
  try {
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length === 0) return trimmed;
    const ext = MIME_TO_EXT[mime] || 'bin';
    const cleanFolder = sanitizePathSegment(folderPrefix);
    const cleanFile = sanitizePathSegment(filePrefix);
    const url = await uploadBufferToVercelBlob(
      buffer,
      `aveeranex/${cleanFolder}/${cleanFile}_${Date.now().toString(36)}.${ext}`,
      mime
    );
    return url || trimmed;
  } catch {
    return trimmed;
  }
}

async function offloadCustomSlotBg(
  slot: any,
  folderPrefix: string,
  slotLabel: string
): Promise<any> {
  if (!slot || typeof slot !== 'object') return slot;
  if (typeof slot.bgImageUrl === 'string' && slot.bgImageUrl.startsWith('data:')) {
    const nextUrl = await offloadDataUrlToVercelBlob(slot.bgImageUrl, folderPrefix, `tpl-${slotLabel}`);
    return { ...slot, bgImageUrl: nextUrl || slot.bgImageUrl };
  }
  return slot;
}

async function offloadLogoArray(arr: any, folderPrefix: string, kind: string): Promise<any> {
  if (!Array.isArray(arr)) return arr;
  return Promise.all(
    arr.map(async (item: any, idx: number) => {
      if (!item || typeof item !== 'object') return item;
      if (typeof item.imageUrl === 'string' && item.imageUrl.startsWith('data:')) {
        const nextUrl = await offloadDataUrlToVercelBlob(
          item.imageUrl,
          folderPrefix,
          `${kind}-${idx}`
        );
        return { ...item, imageUrl: nextUrl || item.imageUrl };
      }
      return item;
    })
  );
}

/**
 * Offloads all embedded base64 data URLs inside certificate template fields into
 * Vercel Blob CDN URLs when `BLOB_READ_WRITE_TOKEN` is configured.
 * Leaves non-data URLs untouched and safely no-ops when Blob is not provisioned yet.
 */
export async function offloadCertTemplateMediaToBlob(
  certCustomLogoUrl: string | undefined,
  certSignaturesRaw: string | Record<string, any> | undefined,
  eventFolderKey: string
): Promise<{
  certCustomLogoUrl: string | undefined;
  certSignaturesStr: string | undefined;
  changed: boolean;
}> {
  if (!isVercelBlobConfigured()) {
    const rawStr =
      certSignaturesRaw === undefined
        ? undefined
        : typeof certSignaturesRaw === 'string'
        ? certSignaturesRaw
        : JSON.stringify(certSignaturesRaw);
    return { certCustomLogoUrl, certSignaturesStr: rawStr, changed: false };
  }

  let changed = false;
  const folder = `cert-${sanitizePathSegment(eventFolderKey || 'master')}`;
  let nextPrimaryLogo = certCustomLogoUrl;
  if (certCustomLogoUrl && certCustomLogoUrl.startsWith('data:')) {
    const uploaded = await offloadDataUrlToVercelBlob(certCustomLogoUrl, folder, 'primary-logo');
    if (uploaded && uploaded !== certCustomLogoUrl) {
      nextPrimaryLogo = uploaded;
      changed = true;
    }
  }

  if (!certSignaturesRaw) {
    return { certCustomLogoUrl: nextPrimaryLogo, certSignaturesStr: undefined, changed };
  }

  let parsed: any;
  try {
    parsed =
      typeof certSignaturesRaw === 'string' ? JSON.parse(certSignaturesRaw) : certSignaturesRaw;
  } catch {
    return {
      certCustomLogoUrl: nextPrimaryLogo,
      certSignaturesStr: typeof certSignaturesRaw === 'string' ? certSignaturesRaw : undefined,
      changed,
    };
  }

  if (Array.isArray(parsed)) {
    const nextSigs = await offloadLogoArray(parsed, folder, 'sig');
    const serialized = JSON.stringify(nextSigs);
    if (serialized !== (typeof certSignaturesRaw === 'string' ? certSignaturesRaw : '')) {
      changed = true;
    }
    return { certCustomLogoUrl: nextPrimaryLogo, certSignaturesStr: serialized, changed };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      certCustomLogoUrl: nextPrimaryLogo,
      certSignaturesStr: typeof certSignaturesRaw === 'string' ? certSignaturesRaw : undefined,
      changed,
    };
  }

  const nextObj: Record<string, any> = { ...parsed };

  const [secLogo, stampUrl, nextExtraLogos, nextBottomLogos, nextSignatures, nextCustomSlot] =
    await Promise.all([
      offloadDataUrlToVercelBlob(nextObj.secondaryLogoUrl, folder, 'secondary-logo'),
      offloadDataUrlToVercelBlob(nextObj.customStampUrl, folder, 'stamp'),
      offloadLogoArray(nextObj.extraLogos, folder, 'extra-logo'),
      offloadLogoArray(nextObj.bottomLogos, folder, 'bottom-logo'),
      offloadLogoArray(nextObj.signatures, folder, 'signature'),
      offloadCustomSlotBg(nextObj.customUploadedTemplate, folder, 'master'),
    ]);

  if (secLogo !== undefined) nextObj.secondaryLogoUrl = secLogo;
  if (stampUrl !== undefined) nextObj.customStampUrl = stampUrl;
  if (nextExtraLogos !== undefined) nextObj.extraLogos = nextExtraLogos;
  if (nextBottomLogos !== undefined) nextObj.bottomLogos = nextBottomLogos;
  if (nextSignatures !== undefined) nextObj.signatures = nextSignatures;
  if (nextCustomSlot !== undefined) nextObj.customUploadedTemplate = nextCustomSlot;

  if (nextObj.roleTemplates && typeof nextObj.roleTemplates === 'object') {
    const roleEntries = await Promise.all(
      Object.entries(nextObj.roleTemplates).map(async ([slotKey, slotVal]) => [
        slotKey,
        await offloadCustomSlotBg(slotVal, folder, `role-${slotKey}`),
      ])
    );
    nextObj.roleTemplates = Object.fromEntries(roleEntries);
  }

  if (Array.isArray(nextObj.certificateOptions)) {
    nextObj.certificateOptions = await Promise.all(
      nextObj.certificateOptions.map(async (opt: any, idx: number) => {
        if (!opt || typeof opt !== 'object' || !opt.template || typeof opt.template !== 'object') {
          return opt;
        }
        const tpl = { ...opt.template };
        const [optSec, optStamp, optExtra, optBot, optSigs, optCustom] = await Promise.all([
          offloadDataUrlToVercelBlob(tpl.secondaryLogoUrl, folder, `opt-${idx}-sec`),
          offloadDataUrlToVercelBlob(tpl.customStampUrl, folder, `opt-${idx}-stamp`),
          offloadLogoArray(tpl.extraLogos, folder, `opt-${idx}-extra`),
          offloadLogoArray(tpl.bottomLogos, folder, `opt-${idx}-bot`),
          offloadLogoArray(tpl.signatures, folder, `opt-${idx}-sig`),
          offloadCustomSlotBg(tpl.customUploadedTemplate, folder, `opt-${idx}-bg`),
        ]);
        if (optSec !== undefined) tpl.secondaryLogoUrl = optSec;
        if (optStamp !== undefined) tpl.customStampUrl = optStamp;
        if (optExtra !== undefined) tpl.extraLogos = optExtra;
        if (optBot !== undefined) tpl.bottomLogos = optBot;
        if (optSigs !== undefined) tpl.signatures = optSigs;
        if (optCustom !== undefined) tpl.customUploadedTemplate = optCustom;
        return { ...opt, template: tpl };
      })
    );
  }

  const nextSerialized = JSON.stringify(nextObj);
  const prevSerialized =
    typeof certSignaturesRaw === 'string' ? certSignaturesRaw : JSON.stringify(certSignaturesRaw);
  if (nextSerialized !== prevSerialized) {
    changed = true;
  }

  return {
    certCustomLogoUrl: nextPrimaryLogo,
    certSignaturesStr: nextSerialized,
    changed,
  };
}

export async function offloadTicketConfigMediaToBlob(
  ticketConfigRaw: string | undefined,
  eventFolderKey: string
): Promise<{ ticketConfig: string | undefined; changed: boolean }> {
  if (!ticketConfigRaw || !isVercelBlobConfigured()) {
    return { ticketConfig: ticketConfigRaw, changed: false };
  }
  try {
    const parsed = JSON.parse(ticketConfigRaw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      typeof parsed.customTemplateUrl === 'string' &&
      parsed.customTemplateUrl.startsWith('data:')
    ) {
      const nextUrl = await offloadDataUrlToVercelBlob(
        parsed.customTemplateUrl,
        `ticket-${sanitizePathSegment(eventFolderKey || 'master')}`,
        'ticket-bg'
      );
      if (nextUrl && nextUrl !== parsed.customTemplateUrl) {
        return {
          ticketConfig: JSON.stringify({ ...parsed, customTemplateUrl: nextUrl }),
          changed: true,
        };
      }
    }
  } catch {}
  return { ticketConfig: ticketConfigRaw, changed: false };
}
