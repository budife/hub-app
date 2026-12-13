import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// Auth sekarang satu halaman dengan switcher Login / Daftar.
// Route lama tetap hidup lewat redirect agar link lama tidak rusak.
// Query `redirect` diteruskan bila ada.
export const load: PageLoad = async ({ url }) => {
  const target = url.searchParams.get('redirect');
  const suffix = target ? `&redirect=${encodeURIComponent(target)}` : '';
  redirect(302, `/login?mode=register${suffix}`);
};
