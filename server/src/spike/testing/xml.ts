// A small, strict XML reader for the spike's guide tests (#14). It accepts an XML declaration, elements, attributes in
// double quotes, text and the five predefined entities, and throws on anything else or on a tag left open or closed
// out of turn. Test support only: tsconfig.build.json leaves src/**/testing/ out of the server build.

export interface XmlElement {
  name: string;
  attributes: Record<string, string>;
  children: XmlElement[];
  text: string;
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const TAG = /^<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/;

function decode(raw: string): string {
  return raw.replace(/&([a-z]+);|&/g, (match: string, name: string | undefined) => {
    if (name === undefined || !(name in ENTITIES)) {
      throw new Error(`a bare or unknown entity: ${match}`);
    }
    return ENTITIES[name];
  });
}

/** The document's root element; throws if the text is not well-formed XML. */
export function parseXml(text: string): XmlElement {
  let rest = text.replace(/^<\?xml[^?]*\?>/, '');
  const root: XmlElement = { name: '#document', attributes: {}, children: [], text: '' };
  const stack: XmlElement[] = [root];

  while (rest.length > 0) {
    const open = rest.indexOf('<');
    const textPart = open === -1 ? rest : rest.slice(0, open);
    if (stack.length === 1 && textPart.trim() !== '') {
      throw new Error('text outside the root element');
    }
    stack[stack.length - 1].text += decode(textPart);
    if (open === -1) {
      break;
    }
    rest = rest.slice(open);

    const match = TAG.exec(rest);
    if (match === null) {
      throw new Error(`not a tag: ${rest.slice(0, 40)}`);
    }
    const [whole, closing, name, attributeText, selfClosing] = match;
    rest = rest.slice(whole.length);
    if (closing === '/') {
      if (stack.length === 1 || stack[stack.length - 1].name !== name) {
        throw new Error(`</${name}> does not close the open element`);
      }
      stack.pop();
      continue;
    }

    const element: XmlElement = { name, attributes: {}, children: [], text: '' };
    for (const attribute of attributeText.matchAll(/([\w:.-]+)="([^"]*)"/g)) {
      if (attribute[1] in element.attributes) {
        throw new Error(`${name} has ${attribute[1]} twice`);
      }
      element.attributes[attribute[1]] = decode(attribute[2]);
    }
    stack[stack.length - 1].children.push(element);
    if (selfClosing !== '/') {
      stack.push(element);
    }
  }

  if (stack.length !== 1) {
    throw new Error(`<${stack[stack.length - 1].name}> is never closed`);
  }
  if (root.children.length !== 1) {
    throw new Error('the document must have exactly one root element');
  }
  return root.children[0];
}