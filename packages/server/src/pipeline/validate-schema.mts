import type { StandardSchemaIssue, StandardSchemaV1 } from '@navios/core'

import { ResponseValidationError, ValidationError } from '../errors/validation-error.mjs'
import { ignore } from '../internal/promises.mjs'

import type { ValidationSource } from '../errors/validation-error.mjs'

/** What a schema validates: a part of the request, or the response. */
export type SchemaTarget = ValidationSource | 'response'

/**
 * Validates `value` with any Standard Schema, synchronously.
 *
 * A schema that validates asynchronously is a defect of the application: a
 * check that has to wait (for a database, for another service) belongs in a
 * guard or in the handler, which have the container and the request. It is
 * refused with an error instead of awaited, so that every schema takes the
 * synchronous path of its library.
 *
 * Zod has already started such a check twice by the time it returns the
 * promise, and has dropped the first attempt. If that one rejects, nobody
 * handles it.
 *
 * @throws {ValidationError | ResponseValidationError} for a value that does not match
 * @throws {Error} for a schema that returns a promise
 */
export function validateSchema(
  schema: StandardSchemaV1,
  value: unknown,
  target: SchemaTarget,
): unknown {
  const result = schema['~standard'].validate(value)
  if (typeof (result as PromiseLike<unknown>).then === 'function') {
    // Nobody waits for it, so its rejection is nobody's either.
    ;(result as PromiseLike<unknown>).then(ignore, ignore)
    throw new Error(
      `[Navios] The schema of the ${target} validates asynchronously, which is not supported. ` +
        `A check that has to wait belongs in a guard or in the handler.`,
    )
  }
  const { issues } = result as { issues?: ReadonlyArray<StandardSchemaIssue> }
  if (issues) {
    throw target === 'response'
      ? new ResponseValidationError(issues)
      : new ValidationError(target, issues)
  }
  return (result as { value: unknown }).value
}
