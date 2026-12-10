(() => {
  'use strict';
  const params = new URLSearchParams(location.search);
  if (params.get('access') !== 'collaborator') return;
  const destination = new URL('/centro-operaciones-prueba/', location.origin);
  if (['inactive','signed_out','session','expired','profile_missing'].includes(params.get('status'))) {
    destination.searchParams.set('status',params.get('status'));
  }
  location.replace(destination);
})();
