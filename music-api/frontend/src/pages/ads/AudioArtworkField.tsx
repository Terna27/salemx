import { uploadCreativeMedia } from '../../lib/adsApi';

export function uploadArtwork(campaign: string | number, audioId: number, image: File, url: string, token: string) {
  if (!Number.isSafeInteger(audioId) || audioId <= 0) throw new Error('Missing audio ID');
  if (!/^image\/(jpeg|png|webp)$/i.test(image.type)) throw new Error('Choose a JPG, PNG or WebP image.');
  // Reserved label used by the delivery query to pair images within this campaign.
  return uploadCreativeMedia(campaign, image, 'Audio artwork #' + audioId, url, token);
}

export function AudioArtworkField({audio, onChange}: {
  audio: File | null;
  onChange: (image: File | null) => void;
}) {
  if (!audio || (audio.type !== 'audio/mpeg' && !/\.mp3$/i.test(audio.name))) return null;
  return (
    <label className="ad-form-group" style={{display:'block', marginBottom:16}}>
      Audio banner (optional)
      <input key={audio.name + audio.lastModified} className="ad-form-input" type="file"
        accept="image/jpeg,image/png,image/webp" onChange={e => onChange(e.target.files?.[0] ?? null)} />
      <small>Use a portrait image (2:3). The banner is reviewed separately and can be added later.</small>
    </label>
  );
}
