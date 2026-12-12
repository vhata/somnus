/** The request is malformed. Answered with 400 and this message. */
export class BadRequest extends Error {}

/** The caller is not allowed in. Answered with 403. */
export class Forbidden extends Error {}

/** The deployment is missing configuration. Answered with 500; nothing is served. */
export class Misconfigured extends Error {}
