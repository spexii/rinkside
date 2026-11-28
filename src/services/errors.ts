/** The input of a change is not valid. The message says why and is safe to show. */
export class InvalidInput extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidInput";
  }
}

/** Something cannot be deleted because other records refer to it. */
export class InUse extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InUse";
  }
}
