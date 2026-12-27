/**
 * A library a dependency asks for in a try/catch and this build does not
 * have. It throws, as a missing module does: an empty one in its place was
 * taken for the library by gesture-handler 3, and the app did not start.
 */
throw new Error('not in this build');
