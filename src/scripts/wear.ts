/** Styles that come with a script, for parts most readers never open. Every page would wait for them otherwise. */
export const wear = (css: string) => {
	const style = document.createElement('style');
	style.textContent = css;
	document.head.append(style);
};
