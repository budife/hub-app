import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

// Route lama Review sudah digabung ke Map (pin dari Feed).
// Tetap ada redirect agar /review tidak jatuh ke catch-all [username].
export const load: PageLoad = async () => {
  redirect(302, '/map');
};
