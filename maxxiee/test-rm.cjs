const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ReactMarkdown = require('react-markdown');

function App() {
  return React.createElement(ReactMarkdown, {
    components: {
      code: (props) => {
        console.log("CODE PROPS:", Object.keys(props), props.inline, props.node?.type);
        return React.createElement('code', null, props.children);
      }
    }
  }, `
This is \`inline\` code.

\`\`\`
This is a block code without lang.
\`\`\`

\`\`\`js
This is a block code with lang.
\`\`\`
  `);
}

renderToStaticMarkup(React.createElement(App));
