/**
 * What kind of file a name is, from its extension, and the glyph each kind is drawn with: one table for every screen
 * that lists files — the Resources share and skill files (`resources_files.ts`, `resources_drawer.ts`) and the
 * Workspaces file tree (`workspace_tree.ts`) — so one file looks the same wherever it is listed. Pure: no DOM.
 */
import type { IconName } from './icon_names.ts';

export type FileKind =
	| 'folder'
	| 'code'
	| 'json'
	| 'sheet'
	| 'image'
	| 'audio'
	| 'video'
	| 'archive'
	| 'text'
	| 'other';

/** The glyph of each kind. */
export const KIND_GLYPHS: Readonly<Record<FileKind, IconName>> = {
	folder: 'folder',
	code: 'file-code',
	json: 'file-json',
	sheet: 'file-spreadsheet',
	image: 'file-image',
	audio: 'file-audio',
	video: 'file-video',
	archive: 'file-archive',
	text: 'file-text',
	other: 'file',
};

const EXTENSIONS: ReadonlyMap<string, FileKind> = new Map(
	([
		[
			'code',
			'ts tsx mts cts js jsx mjs cjs py rb go rs java kt kts c h cc cpp hpp cs php swift sh bash zsh fish ps1 sql ' +
			'html htm css scss sass less vue svelte lua r pl dart scala ex exs erl hs ml clj toml yaml yml ini cfg conf xml ' +
			'gradle mk',
		],
		['json', 'json jsonl ndjson json5 geojson ipynb'],
		['sheet', 'csv tsv xlsx xls ods'],
		['image', 'png jpg jpeg gif svg webp bmp ico avif tif tiff heic'],
		['audio', 'mp3 wav ogg oga flac m4a aac opus'],
		['video', 'mp4 webm mov mkv avi m4v ogv'],
		['archive', 'zip tar gz tgz bz2 xz 7z rar zst jar'],
		['text', 'md markdown txt log rst adoc org tex pdf rtf env lock'],
	] as Array<[FileKind, string]>).flatMap(([kind, list]) => list.split(' ').map((ext) => [ext, kind] as const)),
);

/** The kind of a file from its extension; no extension, or an unknown one, is `other`. */
export function kindOfName(name: string): FileKind {
	const dot = name.lastIndexOf('.');
	return dot <= 0 ? 'other' : EXTENSIONS.get(name.slice(dot + 1).toLowerCase()) ?? 'other';
}
