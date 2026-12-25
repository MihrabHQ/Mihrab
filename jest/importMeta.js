/**
 * `import.meta` in the scripts a test reads (scripts/, tools/,
 * desktop/scripts/): they are modules to Node, and Jest runs everything as
 * CommonJS, where the words are not allowed at all. Used by babel.config.js
 * for tests alone.
 */
module.exports = ({ types: t, template }) => ({
  name: 'import-meta-for-jest',
  visitor: {
    MetaProperty(path) {
      const of = path.parentPath;
      if (!of.isMemberExpression() || of.node.computed) return;
      const name = of.node.property.name;
      if (name === 'dirname') of.replaceWith(t.identifier('__dirname'));
      else if (name === 'filename') of.replaceWith(t.identifier('__filename'));
      else if (name === 'url') of.replaceWith(template.expression.ast('encodeURI(`file://${__filename}`)'));
    },
  },
});
