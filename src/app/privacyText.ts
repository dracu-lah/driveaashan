/** Which wording of a privacy line is true for a build: `key`, `key_counted`, `key_recorded` or `key_both`. */
export const privacySuffix = (counting: boolean, recording: boolean): '' | '_counted' | '_recorded' | '_both' =>
  counting && recording ? '_both' : counting ? '_counted' : recording ? '_recorded' : '';
