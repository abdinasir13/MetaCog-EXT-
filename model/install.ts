import { downloadFiles } from "./download.ts";
import { gteSmallFiles, gteSmallFolder } from "./gte-small.ts";

await downloadFiles(gteSmallFiles, gteSmallFolder);
