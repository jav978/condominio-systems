declare module 'pdfmake/build/pdfmake' {
  const pdfMake: {
    vfs?: Record<string, string>;
    createPdf: (docDefinition: any) => {
      download: (filename?: string) => void;
      open: () => void;
      print: () => void;
    };
  };
  export default pdfMake;
}

declare module 'pdfmake/build/vfs_fonts' {
  const vfsFonts: any;
  export default vfsFonts;
}
