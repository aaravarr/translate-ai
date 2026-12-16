package parser

import (
	"regexp"
	"strconv"
)

type ChineseNumericChapterParser struct {
	pattern *regexp.Regexp
}

func NewChineseNumericChapterParser() *ChineseNumericChapterParser {
	return &ChineseNumericChapterParser{
		pattern: regexp.MustCompile(`^第\s*(\d+)\s*章\s*(.*)$`),
	}
}

func (p *ChineseNumericChapterParser) Parse(line string) (int, string, bool) {
	matches := p.pattern.FindStringSubmatch(line)
	if matches == nil {
		return 0, "", false
	}
	number, err := strconv.Atoi(matches[1])
	if err != nil {
		return 0, "", false
	}
	return number, matches[2], true
}
