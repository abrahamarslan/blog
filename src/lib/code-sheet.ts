import type { AstroUserConfig } from 'astro';

type Shiki = NonNullable<NonNullable<AstroUserConfig['markdown']>['shikiConfig']>;
type Transformer = NonNullable<Shiki['transformers']>[number];

/** Frames each Markdown code block. After the language, a fence can take title="file.ts" for the
    top bar and {2,5-7} for highlighted lines. */
export const codeSheet: Transformer = {
	name: 'code-sheet',
	line(node, number) {
		const ranges = /\{([\d,\s-]+)\}/.exec(this.options.meta?.__raw ?? '')?.[1] ?? '';
		const marked = ranges.split(',').some((range) => {
			const [from, to = from] = range.split('-').map(Number);
			return from > 0 && number >= from && number <= to;
		});
		if (marked) this.addClassToHast(node, 'mark');
	},
	root(root) {
		const title = /title="([^"]*)"/.exec(this.options.meta?.__raw ?? '')?.[1];
		root.children = [
			{
				type: 'element',
				tagName: 'figure',
				properties: { class: 'bp-code' },
				children: [
					{
						type: 'element',
						tagName: 'figcaption',
						properties: {},
						children: [
							{
								type: 'element',
								tagName: 'span',
								properties: {},
								children: [{ type: 'text', value: title ?? this.options.lang }],
							},
						],
					},
					...root.children.filter((child) => child.type === 'element'),
				],
			},
		];
	},
};
