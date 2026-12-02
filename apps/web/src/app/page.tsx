import { redirect } from 'next/navigation';
import { isInstalled } from '@/lib/install/state';

export default async function HomePage() {
  if (!(await isInstalled())) {
    redirect('/install');
  }
  redirect('/dashboard');
}
