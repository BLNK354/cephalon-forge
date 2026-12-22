/** An Amp is named after its prism ("Raplak Amp"); the Mote Prism is the Mote Amp. */
export function ampName(prismName: string): string {
  return prismName.replace(/ Prism$/, " Amp");
}
