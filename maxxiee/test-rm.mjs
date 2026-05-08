import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReactMarkdown from 'react-markdown';

function App() {
  return React.createElement(ReactMarkdown, {
    components: {
      code: (props) => {
        return React.createElement('code', { className: props.className }, props.children);
      }
    }
  }, `
This is \`inline\` code.

\`\`\`
This is a block code without lang.
\`\`\`
  `);
}

console.log(renderToStaticMarkup(React.createElement(App)));
