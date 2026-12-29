import { deflateRawSync } from "node:zlib";

/* =========================================================
   MINIMAL STANDARDS-COMPLIANT ZIP WRITER (ZERO DEPS)
========================================================= */

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntryInput {
  name: string;
  content: string | Buffer;
}

function createZipBuffer(entries: ZipEntryInput[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const fileNameBuf = Buffer.from(entry.name, "utf-8");
    const rawData = Buffer.isBuffer(entry.content)
      ? entry.content
      : Buffer.from(entry.content, "utf-8");
    const compressed = deflateRawSync(rawData);
    const crc = crc32(rawData);

    // Local file header (30 bytes + filename)
    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0); // signature
    localHeader.writeUInt16LE(20, 4); // version needed (2.0)
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 filename flag
    localHeader.writeUInt16LE(8, 8); // compression method: deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawData.length, 22);
    localHeader.writeUInt16LE(fileNameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28); // extra len

    localChunks.push(localHeader, fileNameBuf, compressed);

    // Central directory header (46 bytes + filename)
    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12); // mod time
    centralHeader.writeUInt16LE(0x5421, 14); // mod date
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawData.length, 24);
    centralHeader.writeUInt16LE(fileNameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra len
    centralHeader.writeUInt16LE(0, 32); // comment len
    centralHeader.writeUInt16LE(0, 34); // disk number start
    centralHeader.writeUInt16LE(0, 36); // internal attrs
    centralHeader.writeUInt32LE(0, 38); // external attrs
    centralHeader.writeUInt32LE(offset, 42); // relative offset

    centralChunks.push(centralHeader, fileNameBuf);

    offset += localHeader.length + fileNameBuf.length + compressed.length;
  }

  const centralDirBuf = Buffer.concat(centralChunks);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(entries.length, 8);
  endRecord.writeUInt16LE(entries.length, 10);
  endRecord.writeUInt32LE(centralDirBuf.length, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, centralDirBuf, endRecord]);
}

/* =========================================================
   OOXML HELPERS
========================================================= */

function escapeXml(value: string): string {
  // Strip invalid XML 1.0 control characters while preserving tab, LF, CR
  // eslint-disable-next-line no-control-regex
  const safe = (value || "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
  return safe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

interface TextRunOptions {
  text: string;
  bold?: boolean;
  italic?: boolean;
  sizeHalfPt?: number; // e.g., 22 = 11pt, 24 = 12pt, 36 = 18pt
  colorHex?: string; // e.g., "0F172A"
}

function runXml(opts: TextRunOptions): string {
  const rPrParts: string[] = [
    '<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>',
  ];
  if (opts.bold) rPrParts.push("<w:b/>");
  if (opts.italic) rPrParts.push("<w:i/>");
  if (opts.colorHex) rPrParts.push(`<w:color w:val="${opts.colorHex}"/>`);
  if (opts.sizeHalfPt) {
    rPrParts.push(`<w:sz w:val="${opts.sizeHalfPt}"/>`);
    rPrParts.push(`<w:szCs w:val="${opts.sizeHalfPt}"/>`);
  }
  return `<w:r><w:rPr>${rPrParts.join("")}</w:rPr><w:t xml:space="preserve">${escapeXml(
    opts.text
  )}</w:t></w:r>`;
}

interface ParagraphOptions {
  runs: TextRunOptions[];
  spacingAfter?: number; // in twips (20 twips = 1pt)
  spacingBefore?: number;
  lineSpacing?: number; // 240 = single, 276 = 1.15x
  align?: "left" | "center" | "right" | "both";
  bottomBorderHex?: string;
  leftIndentTwips?: number;
}

function paragraphXml(opts: ParagraphOptions): string {
  const pPrParts: string[] = [];
  if (opts.bottomBorderHex) {
    pPrParts.push(
      `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${opts.bottomBorderHex}"/></w:pBdr>`
    );
  }
  const spacingAttrs: string[] = [];
  if (opts.spacingBefore !== undefined) spacingAttrs.push(`w:before="${opts.spacingBefore}"`);
  if (opts.spacingAfter !== undefined) spacingAttrs.push(`w:after="${opts.spacingAfter}"`);
  if (opts.lineSpacing !== undefined) spacingAttrs.push(`w:line="${opts.lineSpacing}" w:lineRule="auto"`);
  if (spacingAttrs.length > 0) {
    pPrParts.push(`<w:spacing ${spacingAttrs.join(" ")}/>`);
  }
  if (opts.leftIndentTwips) {
    pPrParts.push(`<w:ind w:left="${opts.leftIndentTwips}" w:hanging="240"/>`);
  }
  if (opts.align) {
    pPrParts.push(`<w:jc w:val="${opts.align}"/>`);
  }

  const pPr = pPrParts.length > 0 ? `<w:pPr>${pPrParts.join("")}</w:pPr>` : "";
  const runs = opts.runs.map(runXml).join("");
  return `<w:p>${pPr}${runs}</w:p>`;
}

function sectionHeaderXml(title: string): string {
  return paragraphXml({
    runs: [
      {
        text: title.toUpperCase(),
        bold: true,
        sizeHalfPt: 22,
        colorHex: "0F172A",
      },
    ],
    spacingBefore: 200,
    spacingAfter: 100,
    bottomBorderHex: "0F172A",
  });
}

function bulletXml(text: string): string {
  const clean = text.replace(/^[•\-\*]\s*/, "").trim();
  return paragraphXml({
    runs: [
      { text: "•  ", bold: true, sizeHalfPt: 21, colorHex: "334155" },
      { text: clean, sizeHalfPt: 21, colorHex: "1E293B" },
    ],
    spacingAfter: 60,
    lineSpacing: 264,
    leftIndentTwips: 360,
  });
}

function wrapDocxArchive(bodyXml: string): Buffer {
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults>
    <w:rPrDefault>
      <w:rPr>
        <w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>
        <w:sz w:val="22"/>
        <w:szCs w:val="22"/>
        <w:color w:val="1E293B"/>
      </w:rPr>
    </w:rPrDefault>
  </w:docDefaults>
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:pPr>
      <w:spacing w:after="120" w:line="276" w:lineRule="auto"/>
    </w:pPr>
  </w:style>
</w:styles>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  return createZipBuffer([
    { name: "[Content_Types].xml", content: contentTypesXml },
    { name: "_rels/.rels", content: rootRelsXml },
    { name: "word/_rels/document.xml.rels", content: docRelsXml },
    { name: "word/styles.xml", content: stylesXml },
    { name: "word/document.xml", content: documentXml },
  ]);
}

/* =========================================================
   COVER LETTER DOCX BUILDER
========================================================= */

export interface CoverLetterDocxInput {
  category?: "job" | "scholarship" | string;
  senderName: string;
  senderEmail?: string;
  senderPhone?: string;
  senderAddress?: string;
  recipientName?: string;
  recipientTitle?: string;
  organization?: string;
  targetRoleOrProgram?: string;
  subjectLine?: string;
  content: string;
  dateStr?: string;
}

export function buildCoverLetterDocx(data: CoverLetterDocxInput): Buffer {
  const parts: string[] = [];

  // Sender Header
  parts.push(
    paragraphXml({
      runs: [
        {
          text: (data.senderName || "Applicant").toUpperCase(),
          bold: true,
          sizeHalfPt: 34,
          colorHex: "0F172A",
        },
      ],
      spacingAfter: 60,
    })
  );

  const contactBits = [
    data.senderAddress,
    data.senderPhone,
    data.senderEmail,
  ].filter((v): v is string => Boolean(v && v.trim()));

  if (contactBits.length > 0) {
    parts.push(
      paragraphXml({
        runs: [
          {
            text: contactBits.join("  |  "),
            sizeHalfPt: 20,
            colorHex: "475569",
          },
        ],
        spacingAfter: 180,
        bottomBorderHex: "0F172A",
      })
    );
  }

  // Date
  const formattedDate =
    data.dateStr ||
    new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

  parts.push(
    paragraphXml({
      runs: [{ text: formattedDate, sizeHalfPt: 22, colorHex: "334155" }],
      spacingBefore: 160,
      spacingAfter: 160,
    })
  );

  // Recipient Block
  const recipientLines = [
    data.recipientName,
    data.recipientTitle,
    data.organization,
  ].filter((v): v is string => Boolean(v && v.trim()));

  for (let i = 0; i < recipientLines.length; i++) {
    parts.push(
      paragraphXml({
        runs: [
          {
            text: recipientLines[i],
            bold: i === 0,
            sizeHalfPt: 22,
            colorHex: "1E293B",
          },
        ],
        spacingAfter: i === recipientLines.length - 1 ? 180 : 40,
      })
    );
  }

  // Subject Line
  if (data.subjectLine && data.subjectLine.trim()) {
    parts.push(
      paragraphXml({
        runs: [
          {
            text: data.subjectLine.trim(),
            bold: true,
            sizeHalfPt: 22,
            colorHex: "0F172A",
          },
        ],
        spacingBefore: 60,
        spacingAfter: 180,
      })
    );
  }

  // Body paragraphs
  const paragraphs = (data.content || "")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  for (const para of paragraphs) {
    // Handle single newlines within a paragraph (e.g., sign-off block)
    const lines = para.split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length === 1) {
      parts.push(
        paragraphXml({
          runs: [{ text: lines[0], sizeHalfPt: 22, colorHex: "1E293B" }],
          spacingAfter: 160,
          lineSpacing: 276,
          align: "both",
        })
      );
    } else {
      for (let i = 0; i < lines.length; i++) {
        parts.push(
          paragraphXml({
            runs: [{ text: lines[i], sizeHalfPt: 22, colorHex: "1E293B" }],
            spacingAfter: i === lines.length - 1 ? 160 : 40,
            lineSpacing: 276,
          })
        );
      }
    }
  }

  return wrapDocxArchive(parts.join("\n"));
}

/* =========================================================
   CV / RESUME DOCX BUILDER
========================================================= */

export interface CvDocxInput {
  templateType?: string;
  personalInfo: {
    firstName?: string;
    lastName?: string;
    position?: string;
    email?: string;
    phone?: string;
    address?: string;
  };
  links?: {
    linkedIn?: string;
    portfolio?: string;
    github?: string;
    twitter?: string;
  };
  professionalSummary?: string;
  academicProfile?: string;
  careerObjective?: string;
  researchInterests?: string[];
  skills?: string[];
  skillCategories?: Array<{ category: string; items: string[] }>;
  transferableSkills?: string[];
  experiences?: Array<{
    company?: string;
    role?: string;
    startDate?: string;
    endDate?: string;
    isCurrent?: boolean;
    description?: string;
  }>;
  educations?: Array<{
    institution?: string;
    department?: string;
    degree?: string;
    startDate?: string;
    endDate?: string;
    location?: string;
    studyPeriod?: string;
    cgpa?: string;
    classification?: string;
  }>;
  projects?: Array<{
    name?: string;
    description?: string;
    technologies?: string[];
    link?: string;
  }>;
  researchExperiences?: Array<{
    projectRole?: string;
    title?: string;
    institution?: string;
    year?: string;
    objective?: string;
    responsibilities?: string[];
    relevance?: string;
  }>;
  references?: Array<{
    name?: string;
    position?: string;
    company?: string;
    email?: string;
    phone?: string;
  }>;
  referencesNote?: string;
}

export function buildCvDocx(resume: CvDocxInput): Buffer {
  const parts: string[] = [];
  const isAcademic = resume.templateType === "academic";
  const fullName = `${resume.personalInfo?.firstName || ""} ${
    resume.personalInfo?.lastName || ""
  }`.trim() || "APPLICANT NAME";

  // Name Header
  parts.push(
    paragraphXml({
      runs: [
        {
          text: fullName.toUpperCase(),
          bold: true,
          sizeHalfPt: 36,
          colorHex: "0F172A",
        },
      ],
      align: isAcademic ? "left" : "center",
      spacingAfter: 40,
    })
  );

  if (resume.personalInfo?.position) {
    parts.push(
      paragraphXml({
        runs: [
          {
            text: resume.personalInfo.position,
            bold: true,
            sizeHalfPt: 24,
            colorHex: "334155",
          },
        ],
        align: isAcademic ? "left" : "center",
        spacingAfter: 60,
      })
    );
  }

  const contactBits = [
    resume.personalInfo?.address,
    resume.personalInfo?.phone,
    resume.personalInfo?.email,
    resume.links?.linkedIn,
    resume.links?.github,
    resume.links?.portfolio,
  ].filter((v): v is string => Boolean(v && v.trim()));

  if (contactBits.length > 0) {
    parts.push(
      paragraphXml({
        runs: [
          {
            text: contactBits.join("  |  "),
            sizeHalfPt: 19,
            colorHex: "475569",
          },
        ],
        align: isAcademic ? "left" : "center",
        spacingAfter: 160,
      })
    );
  }

  // Summary / Academic Profile
  const summaryText = isAcademic
    ? resume.academicProfile || resume.professionalSummary
    : resume.professionalSummary;

  if (summaryText && summaryText.trim()) {
    parts.push(sectionHeaderXml(isAcademic ? "Academic Profile" : "Professional Summary"));
    parts.push(
      paragraphXml({
        runs: [{ text: summaryText.trim(), sizeHalfPt: 21, colorHex: "1E293B" }],
        spacingAfter: 120,
        lineSpacing: 276,
        align: "both",
      })
    );
  }

  // Research Interests (Academic)
  if (isAcademic && resume.researchInterests && resume.researchInterests.length > 0) {
    parts.push(sectionHeaderXml("Research Interests"));
    parts.push(
      paragraphXml({
        runs: [
          {
            text: resume.researchInterests.join(" • "),
            sizeHalfPt: 21,
            colorHex: "1E293B",
          },
        ],
        spacingAfter: 120,
      })
    );
  }

  // Skills
  if (isAcademic && resume.skillCategories && resume.skillCategories.some((c) => c.items.length > 0)) {
    parts.push(sectionHeaderXml("Technical & Research Skills"));
    for (const cat of resume.skillCategories) {
      if (!cat.items || cat.items.length === 0) continue;
      parts.push(
        paragraphXml({
          runs: [
            { text: `${cat.category}: `, bold: true, sizeHalfPt: 21, colorHex: "0F172A" },
            { text: cat.items.join(", "), sizeHalfPt: 21, colorHex: "1E293B" },
          ],
          spacingAfter: 60,
        })
      );
    }
  } else if (resume.skills && resume.skills.length > 0) {
    parts.push(sectionHeaderXml("Skills"));
    parts.push(
      paragraphXml({
        runs: [
          {
            text: resume.skills.join(" • "),
            sizeHalfPt: 21,
            colorHex: "1E293B",
          },
        ],
        spacingAfter: 120,
      })
    );
  }

  // Work Experience
  if (resume.experiences && resume.experiences.length > 0) {
    parts.push(
      sectionHeaderXml(
        isAcademic ? "Professional & Teaching Experience" : "Work Experience"
      )
    );
    for (const exp of resume.experiences) {
      const dateStr = exp.startDate
        ? `${exp.startDate} – ${exp.isCurrent ? "Present" : exp.endDate || ""}`
        : "";
      parts.push(
        paragraphXml({
          runs: [
            { text: exp.role || "Role", bold: true, sizeHalfPt: 22, colorHex: "0F172A" },
            { text: exp.company ? `  |  ${exp.company}` : "", bold: true, sizeHalfPt: 21, colorHex: "334155" },
            { text: dateStr ? `  (${dateStr})` : "", italic: true, sizeHalfPt: 20, colorHex: "64748B" },
          ],
          spacingBefore: 80,
          spacingAfter: 60,
        })
      );

      if (exp.description) {
        const lines = exp.description
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean);
        for (const line of lines) {
          parts.push(bulletXml(line));
        }
      }
    }
  }

  // Research Experiences (Academic)
  if (isAcademic && resume.researchExperiences && resume.researchExperiences.length > 0) {
    parts.push(sectionHeaderXml("Research Experience"));
    for (const re of resume.researchExperiences) {
      parts.push(
        paragraphXml({
          runs: [
            { text: re.title || "Research Project", bold: true, sizeHalfPt: 22, colorHex: "0F172A" },
            { text: re.institution ? `  —  ${re.institution}` : "", sizeHalfPt: 21, colorHex: "334155" },
            { text: re.year ? ` (${re.year})` : "", italic: true, sizeHalfPt: 20, colorHex: "64748B" },
          ],
          spacingBefore: 80,
          spacingAfter: 60,
        })
      );
      if (re.objective) {
        parts.push(
          paragraphXml({
            runs: [
              { text: "Objective: ", bold: true, sizeHalfPt: 21 },
              { text: re.objective, sizeHalfPt: 21 },
            ],
            spacingAfter: 60,
          })
        );
      }
      if (Array.isArray(re.responsibilities)) {
        for (const resp of re.responsibilities) {
          if (resp.trim()) parts.push(bulletXml(resp));
        }
      }
      if (re.relevance) {
        parts.push(
          paragraphXml({
            runs: [
              { text: "Relevance: ", bold: true, sizeHalfPt: 21 },
              { text: re.relevance, sizeHalfPt: 21 },
            ],
            spacingAfter: 80,
          })
        );
      }
    }
  }

  // Education
  if (resume.educations && resume.educations.length > 0) {
    parts.push(sectionHeaderXml("Education"));
    for (const edu of resume.educations) {
      const period =
        edu.studyPeriod ||
        (edu.startDate ? `${edu.startDate} – ${edu.endDate || "Present"}` : "");
      const degreeLine = [edu.degree, edu.department ? `in ${edu.department}` : ""]
        .filter(Boolean)
        .join(" ");

      parts.push(
        paragraphXml({
          runs: [
            { text: edu.institution || "Institution", bold: true, sizeHalfPt: 22, colorHex: "0F172A" },
            { text: period ? `  (${period})` : "", italic: true, sizeHalfPt: 20, colorHex: "64748B" },
          ],
          spacingBefore: 80,
          spacingAfter: 40,
        })
      );

      if (degreeLine || edu.cgpa || edu.classification) {
        const meta = [
          degreeLine,
          edu.cgpa ? `CGPA: ${edu.cgpa}` : "",
          edu.classification,
        ]
          .filter(Boolean)
          .join("  •  ");
        parts.push(
          paragraphXml({
            runs: [{ text: meta, sizeHalfPt: 21, colorHex: "334155" }],
            spacingAfter: 80,
          })
        );
      }
    }
  }

  // Projects
  if (!isAcademic && resume.projects && resume.projects.length > 0) {
    parts.push(sectionHeaderXml("Projects"));
    for (const proj of resume.projects) {
      parts.push(
        paragraphXml({
          runs: [
            { text: proj.name || "Project", bold: true, sizeHalfPt: 22, colorHex: "0F172A" },
            { text: proj.link ? `  (${proj.link})` : "", sizeHalfPt: 19, colorHex: "475569" },
          ],
          spacingBefore: 80,
          spacingAfter: 40,
        })
      );
      if (proj.description) {
        parts.push(
          paragraphXml({
            runs: [{ text: proj.description, sizeHalfPt: 21, colorHex: "1E293B" }],
            spacingAfter: 40,
          })
        );
      }
      if (proj.technologies && proj.technologies.length > 0) {
        parts.push(
          paragraphXml({
            runs: [
              { text: "Technologies: ", bold: true, sizeHalfPt: 20, colorHex: "334155" },
              { text: proj.technologies.join(", "), sizeHalfPt: 20, colorHex: "475569" },
            ],
            spacingAfter: 80,
          })
        );
      }
    }
  }

  // Career Objective (Academic)
  if (isAcademic && resume.careerObjective && resume.careerObjective.trim()) {
    parts.push(sectionHeaderXml("Career Objective"));
    parts.push(
      paragraphXml({
        runs: [{ text: resume.careerObjective.trim(), sizeHalfPt: 21, colorHex: "1E293B" }],
        spacingAfter: 100,
      })
    );
  }

  // References
  if (resume.references && resume.references.length > 0) {
    parts.push(sectionHeaderXml("References"));
    for (const ref of resume.references) {
      const refText = [
        ref.name,
        ref.position,
        ref.company,
        ref.email,
        ref.phone,
      ]
        .filter(Boolean)
        .join("  •  ");
      if (refText) {
        parts.push(
          paragraphXml({
            runs: [{ text: refText, sizeHalfPt: 21, colorHex: "1E293B" }],
            spacingAfter: 60,
          })
        );
      }
    }
  } else if (isAcademic && resume.referencesNote) {
    parts.push(sectionHeaderXml("References"));
    parts.push(
      paragraphXml({
        runs: [{ text: resume.referencesNote, sizeHalfPt: 21, colorHex: "334155" }],
        spacingAfter: 80,
      })
    );
  }

  return wrapDocxArchive(parts.join("\n"));
}
