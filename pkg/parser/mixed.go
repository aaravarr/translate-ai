package parser

import "regexp"

// MixedChapterParser 处理混合格式章节标题（中文数字和阿拉伯数字）
type MixedChapterParser struct {
	pattern *regexp.Regexp
}

// NewMixedChapterParser 创建新的 MixedChapterParser 实例
func NewMixedChapterParser() *MixedChapterParser {
	return &MixedChapterParser{
		// 修改正则表达式，允许没有“第”字和“章”字的情况
		pattern: regexp.MustCompile(`^([一二三四五六七八九十百千万零\d]+|\d+)\s(.*)$`),
	}
}

// Parse 解析混合格式章节标题
func (p *MixedChapterParser) Parse(line string) (int, string, bool) {
	matches := p.pattern.FindStringSubmatch(line)
	if matches == nil {
		return 0, "", false
	}

	// 优先处理阿拉伯数字
	number := parseNumber(matches[1])
	return number, matches[2], true
}
