package parser

import "regexp"

func NewChineseChapterParser() *ChineseChapterParser {
	return &ChineseChapterParser{
		// 修改正则表达式来捕获标题部分
		pattern: regexp.MustCompile(`^第\s*([一二三四五六七八九十百千万零\d]+)\s*章\s*(.*)$`),
	}
}

func (p *ChineseChapterParser) Parse(line string) (int, string, bool) {
	matches := p.pattern.FindStringSubmatch(line)
	if matches == nil {
		return 0, "", false
	}
	return parseChineseNumber(matches[1]), matches[2], true
}
