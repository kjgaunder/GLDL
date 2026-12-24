// A rookie profile's address, kept apart from the page so search and menus can link to it without loading the page.
export const prospectSlug = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const prospectHref = (name: string) => `/explore/prospect/${prospectSlug(name)}`;
