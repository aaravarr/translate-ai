package parser

import (
	"regexp"
	"strconv"
	"strings"
)

type NumberChapterParser struct {
	pattern *regexp.Regexp
}

func NewNumberChapterParser() *NumberChapterParser {
	return &NumberChapterParser{
		pattern: regexp.MustCompile(`^(\d+)(?:\.?)\s*(.*)$`),
	}
}

func (p *NumberChapterParser) Parse(line string) (int, string, bool) {
	line = strings.TrimSpace(line)
	matches := p.pattern.FindStringSubmatch(line)

	if matches == nil {
		return 0, "", false
	}

	num, err := strconv.Atoi(matches[1])
	if err != nil {
		return 0, "", false
	}

	title := matches[2]

	return num, title, true
}
