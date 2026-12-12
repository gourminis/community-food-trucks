export interface ValidationIssue {
  id: string;
  type: 'error' | 'warning' | 'a11y' | 'info';
  category: 'SYNTAX' | 'VARIABLES' | 'ACCESSIBILITY' | 'BEST_PRACTICES';
  title: string;
  message: string;
  fixSuggestion?: string;
  autoFixCode?: string;
}

export interface ValidationSummary {
  issues: ValidationIssue[];
  errorCount: number;
  warningCount: number;
  a11yCount: number;
  score: number; // 0 to 100
  isValid: boolean;
}

export const KNOWN_VALID_VARIABLES = [
  'clientName',
  'clientEmail',
  'companyName',
  'eventDate',
  'guestCount',
  'truckName',
  'bidTotal',
  'depositAmount',
  'magicLink',
  'locationName',
  'supportPhone'
];

/**
 * Real-time validator for HTML, MJML, and SMS template content
 */
export function validateTemplate(params: {
  channel: 'email' | 'sms';
  codeFormat: 'html' | 'mjml';
  subject: string;
  htmlCode: string;
  mjmlCode: string;
  smsText: string;
  sampleVars?: Record<string, string>;
}): ValidationSummary {
  const issues: ValidationIssue[] = [];

  const { channel, codeFormat, subject, htmlCode, mjmlCode, smsText } = params;

  // ================= 1. SMS VALIDATION =================
  if (channel === 'sms') {
    if (!smsText.trim()) {
      issues.push({
        id: 'sms_empty',
        type: 'error',
        category: 'SYNTAX',
        title: 'Empty SMS Body',
        message: 'SMS message text cannot be empty.',
        fixSuggestion: 'Add message text containing event details and {{magicLink}}.'
      });
    }

    if (smsText.length > 320) {
      issues.push({
        id: 'sms_too_long',
        type: 'warning',
        category: 'BEST_PRACTICES',
        title: 'Multi-Segment SMS (3+ Messages)',
        message: `Current length (${smsText.length} chars) will result in 3+ SMS segments, increasing carrier costs.`,
        fixSuggestion: 'Shorten message text to under 160 characters for a single segment.'
      });
    }

    if (!smsText.includes('{{magicLink}}') && !smsText.includes('http')) {
      issues.push({
        id: 'sms_missing_link',
        type: 'info',
        category: 'BEST_PRACTICES',
        title: 'Missing Actionable Link',
        message: 'SMS template does not include {{magicLink}} for the client to review their proposal.',
        fixSuggestion: 'Add {{magicLink}} to give recipients direct 1-click proposal access.'
      });
    }
  }

  // ================= 2. EMAIL SUBJECT LINE VALIDATION =================
  if (channel === 'email') {
    if (!subject.trim()) {
      issues.push({
        id: 'subj_empty',
        type: 'error',
        category: 'SYNTAX',
        title: 'Missing Subject Line',
        message: 'Email subject line is empty. Unsent emails will be rejected by inbox providers.',
        fixSuggestion: 'Add a descriptive subject line like "🍱 Catering RFP Proposal — {{companyName}}".'
      });
    } else if (subject.length > 70) {
      issues.push({
        id: 'subj_long',
        type: 'warning',
        category: 'BEST_PRACTICES',
        title: 'Long Subject Line',
        message: `Subject line is ${subject.length} characters long. Mobile email clients truncate subjects over 50-60 chars.`,
        fixSuggestion: 'Keep the subject line under 60 characters for optimal mobile preview.'
      });
    }

    // Check for malformed braces in subject
    const unclosedSubjectBraces = (subject.match(/{{[^}]*$/g) || []).length;
    const unopenedSubjectBraces = (subject.match(/^[^{]*}}/g) || []).length;
    if (unclosedSubjectBraces > 0 || unopenedSubjectBraces > 0) {
      issues.push({
        id: 'subj_malformed_placeholder',
        type: 'error',
        category: 'SYNTAX',
        title: 'Malformed Variable Braces in Subject',
        message: 'Subject line contains unclosed or extra curly braces like {{placeholder without closing }}.',
        fixSuggestion: 'Ensure all variables use exact double curly braces {{variableName}}.'
      });
    }
  }

  // ================= 3. HTML / MJML CODE SYNTAX VALIDATION =================
  const codeToValidate = channel === 'email' ? (codeFormat === 'html' ? htmlCode : mjmlCode) : smsText;

  if (channel === 'email') {
    if (!codeToValidate.trim()) {
      issues.push({
        id: 'code_empty',
        type: 'error',
        category: 'SYNTAX',
        title: 'Empty Template Code',
        message: 'Template code is empty.',
        fixSuggestion: 'Insert HTML or load a preset template from the toolbar.'
      });
    }

    // Check for malformed placeholder syntax in HTML code
    const malformedSingleBrace = codeToValidate.match(/(?<!{){[a-zA-Z0-9_]+}(?!})/g);
    if (malformedSingleBrace && malformedSingleBrace.length > 0) {
      issues.push({
        id: 'malformed_single_brace',
        type: 'warning',
        category: 'VARIABLES',
        title: 'Single Curly Brace Detected',
        message: `Found single curly brace syntax (${malformedSingleBrace[0]}). Variables require double curly braces {{varName}}.`,
        fixSuggestion: `Replace ${malformedSingleBrace[0]} with {${malformedSingleBrace[0]}}.`
      });
    }

    // Check unclosed braces
    const openBraceMatches = (codeToValidate.match(/{{/g) || []).length;
    const closeBraceMatches = (codeToValidate.match(/}}/g) || []).length;
    if (openBraceMatches !== closeBraceMatches) {
      issues.push({
        id: 'unmatched_braces',
        type: 'error',
        category: 'SYNTAX',
        title: 'Unmatched Variable Braces',
        message: `Found ${openBraceMatches} opening {{ braces but ${closeBraceMatches} closing }} braces.`,
        fixSuggestion: 'Check all template variables and ensure every {{ opens and closes with }}.'
      });
    }

    // Extract all {{placeholders}} and check against known valid variables
    const extractedVars = Array.from(codeToValidate.matchAll(/{{\s*([a-zA-Z0-9_]+)\s*}}/g)).map((m) => m[1]);
    const unknownVars = extractedVars.filter((v) => !KNOWN_VALID_VARIABLES.includes(v));
    if (unknownVars.length > 0) {
      const uniqueUnknown = Array.from(new Set(unknownVars));
      issues.push({
        id: 'unknown_variables',
        type: 'warning',
        category: 'VARIABLES',
        title: 'Unrecognized Variable Name',
        message: `Variables (${uniqueUnknown.map((v) => `{{${v}}}`).join(', ')}) are not in the standard payload schema.`,
        fixSuggestion: `Did you mean ${uniqueUnknown.map((v) => `{{${findClosestVariable(v)}}}`).join(' or ')}?`
      });
    }

    // Check for critical missing proposal variables
    if (!codeToValidate.includes('{{magicLink}}') && !codeToValidate.includes('href=')) {
      issues.push({
        id: 'missing_magic_link',
        type: 'warning',
        category: 'VARIABLES',
        title: 'Missing Call-To-Action Link',
        message: 'Template contains no {{magicLink}} or clickable button for the client to review their proposal.',
        fixSuggestion: 'Add an <a href="{{magicLink}}">Review Proposal</a> button.'
      });
    }

    // HTML-specific syntax & structure checks
    if (codeFormat === 'html') {
      // Check for unclosed <div> tags
      const openDivs = (htmlCode.match(/<div[\s>]/gi) || []).length;
      const closeDivs = (htmlCode.match(/<\/div>/gi) || []).length;
      if (openDivs !== closeDivs) {
        issues.push({
          id: 'unclosed_divs',
          type: 'error',
          category: 'SYNTAX',
          title: 'Unclosed HTML <div> Tags',
          message: `Found ${openDivs} opening <div> tags but ${closeDivs} closing </div> tags. Unclosed divs break email layout rendering.`,
          fixSuggestion: 'Add missing </div> closing tags.'
        });
      }

      // Check for unclosed <table> tags
      const openTables = (htmlCode.match(/<table[\s>]/gi) || []).length;
      const closeTables = (htmlCode.match(/<\/table>/gi) || []).length;
      if (openTables !== closeTables) {
        issues.push({
          id: 'unclosed_tables',
          type: 'error',
          category: 'SYNTAX',
          title: 'Unclosed <table> Tags',
          message: `Found ${openTables} opening <table> tags but ${closeTables} closing </table> tags.`,
          fixSuggestion: 'Ensure every <table> tag has a matching </table> closing tag.'
        });
      }

      // Check for MJML tags mistakenly placed in HTML mode
      if (/<mj-/i.test(htmlCode)) {
        issues.push({
          id: 'mjml_in_html',
          type: 'error',
          category: 'SYNTAX',
          title: 'MJML Tags Found in HTML Mode',
          message: 'Found <mj-*> tags inside HTML code mode. Email clients cannot render MJML tags directly without compilation.',
          fixSuggestion: 'Switch format to "MJML" mode or replace <mj-*> tags with standard HTML <div> or <table> elements.'
        });
      }

      // ================= 4. ACCESSIBILITY & EMAIL INBOX COMPLIANCE =================
      // Check for <img> tags without alt attribute
      const imgTagsWithoutAlt = htmlCode.match(/<img(?![^>]*\balt=)[^>]*>/gi);
      if (imgTagsWithoutAlt && imgTagsWithoutAlt.length > 0) {
        issues.push({
          id: 'img_missing_alt',
          type: 'a11y',
          category: 'ACCESSIBILITY',
          title: 'Images Missing Alt Text',
          message: `Found ${imgTagsWithoutAlt.length} image(s) without an alt="..." attribute. Screen readers and email clients with image loading disabled require alt text.`,
          fixSuggestion: 'Add alt="Catering Image" or alt="" to decorative images.'
        });
      }

      // Check for extremely small font sizes (< 11px)
      const tinyFontSizes = htmlCode.match(/font-size:\s*([0-9]+)px/gi);
      if (tinyFontSizes) {
        const smallSizes = tinyFontSizes.filter((f) => {
          const num = parseInt(f.replace(/[^0-9]/g, ''), 10);
          return num < 10;
        });
        if (smallSizes.length > 0) {
          issues.push({
            id: 'tiny_font_size',
            type: 'a11y',
            category: 'ACCESSIBILITY',
            title: 'Tiny Font Size (< 10px)',
            message: 'Found text styling under 10px. Extremely small text triggers spam filters and is illegible on mobile devices.',
            fixSuggestion: 'Increase font sizes to at least 11px or 12px for body and legal disclaimers.'
          });
        }
      }

      // Check for missing font-family specification
      if (!/font-family:/i.test(htmlCode)) {
        issues.push({
          id: 'missing_font_family',
          type: 'info',
          category: 'BEST_PRACTICES',
          title: 'No Explicit Font Family Defined',
          message: 'Email container does not specify a fallback font family.',
          fixSuggestion: 'Add style="font-family: Arial, sans-serif;" to your outer container div.'
        });
      }
    } else if (codeFormat === 'mjml') {
      // MJML specific checks
      if (!/<mjml>/i.test(mjmlCode) || !/<\/mjml>/i.test(mjmlCode)) {
        issues.push({
          id: 'mjml_wrapper_missing',
          type: 'error',
          category: 'SYNTAX',
          title: 'Missing <mjml> Outer Tag',
          message: 'MJML document must start with <mjml> and end with </mjml>.',
          fixSuggestion: 'Wrap your markup inside <mjml><mj-body>...</mj-body></mjml>.'
        });
      }
    }
  }

  // Calculate overall health score (100 - weighted deductions)
  const errorCount = issues.filter((i) => i.type === 'error').length;
  const warningCount = issues.filter((i) => i.type === 'warning').length;
  const a11yCount = issues.filter((i) => i.type === 'a11y').length;

  let score = 100 - (errorCount * 25 + warningCount * 10 + a11yCount * 5);
  if (score < 0) score = 0;

  return {
    issues,
    errorCount,
    warningCount,
    a11yCount,
    score,
    isValid: errorCount === 0
  };
}

function findClosestVariable(input: string): string {
  const lower = input.toLowerCase();
  for (const valid of KNOWN_VALID_VARIABLES) {
    if (valid.toLowerCase().includes(lower) || lower.includes(valid.toLowerCase())) {
      return valid;
    }
  }
  return 'clientName';
}
