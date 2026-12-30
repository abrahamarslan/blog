// Lucide icons as text, for HTML that's written by a function: a picture's details, the viewer and the
// wall. Components import the same files directly.
import back from 'lucide-static/icons/arrow-left.svg?raw';
import on from 'lucide-static/icons/arrow-right.svg?raw';
import out from 'lucide-static/icons/arrow-up-right.svg?raw';
import saved from 'lucide-static/icons/bookmark.svg?raw';
import calendar from 'lucide-static/icons/calendar.svg?raw';
import photo from 'lucide-static/icons/camera.svg?raw';
import left from 'lucide-static/icons/chevron-left.svg?raw';
import right from 'lucide-static/icons/chevron-right.svg?raw';
import up from 'lucide-static/icons/chevron-up.svg?raw';
import split from 'lucide-static/icons/chevrons-left-right.svg?raw';
import diagram from 'lucide-static/icons/drafting-compass.svg?raw';
import down from 'lucide-static/icons/chevron-down.svg?raw';
import broken from 'lucide-static/icons/image-off.svg?raw';
import images from 'lucide-static/icons/images.svg?raw';
import info from 'lucide-static/icons/info.svg?raw';
import link from 'lucide-static/icons/link.svg?raw';
import locate from 'lucide-static/icons/locate-fixed.svg?raw';
import place from 'lucide-static/icons/map-pin.svg?raw';
import map from 'lucide-static/icons/map.svg?raw';
import enlarge from 'lucide-static/icons/maximize-2.svg?raw';
import shrink from 'lucide-static/icons/minimize-2.svg?raw';
import minus from 'lucide-static/icons/minus.svg?raw';
import note from 'lucide-static/icons/pencil-line.svg?raw';
import quote from 'lucide-static/icons/quote.svg?raw';
import screenshot from 'lucide-static/icons/monitor.svg?raw';
import colors from 'lucide-static/icons/palette.svg?raw';
import pause from 'lucide-static/icons/pause.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import walk from 'lucide-static/icons/route.svg?raw';
import ruler from 'lucide-static/icons/ruler.svg?raw';
import point from 'lucide-static/icons/scan.svg?raw';
import compare from 'lucide-static/icons/square-split-horizontal.svg?raw';
import light from 'lucide-static/icons/sun.svg?raw';
import tags from 'lucide-static/icons/tag.svg?raw';
import person from 'lucide-static/icons/user.svg?raw';
import people from 'lucide-static/icons/users.svg?raw';
import close from 'lucide-static/icons/x.svg?raw';

const files = { back, on, out, saved, calendar, photo, left, right, up, down, note, quote, split, diagram, broken, images, info, link, locate, place, map, enlarge, shrink, minus, screenshot, colors, pause, play, plus, walk, ruler, point, compare, light, tags, person, people, close };
export type Icon = keyof typeof files;

/** 16 beside a word, 20 alone in a button. The icon's SVG, hidden from screen readers: the words beside it, or a label, say what it means. */
export const icon = (name: Icon, size: 16 | 20 = 16) =>
	files[name]
		.replace(/<!--[\s\S]*?-->\s*/, '')
		.replace(/\sclass="[^"]*"/, '')
		.replace(/width="24"\s+height="24"/, `width="${size}" height="${size}" aria-hidden="true"`)
		.replace(/\s*\n\s*/g, ' ')
		.trim();
