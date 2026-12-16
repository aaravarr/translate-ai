package parser

import (
	"regexp"
	"strings"
)

type Chapter struct {
	Number int    // 章节序号
	Title  string // 章节标题
	Text   string // 章节内容
}

var parsers = []ChapterParser{
	NewChineseChapterParser(),
	NewChineseNumericChapterParser(),
	NewNumberChapterParser(),
	NewMixedChapterParser(),
}

// ChapterParser 定义了章节解析器的接口
type ChapterParser interface {
	// Parse 解析章节标题，返回章节号和标题（如果是章节标题）以及是否是章节标题
	Parse(line string) (number int, title string, ok bool)
}

// ChineseChapterParser 处理中文格式的章节标题
type ChineseChapterParser struct {
	pattern *regexp.Regexp
}

func parseChapterLine(line string) (int, string, bool) {
	for _, parser := range parsers {
		if num, title, ok := parser.Parse(line); ok {
			return num, title, true
		}
	}
	return 0, "", false
}

func SplitChapters(lines []string) []Chapter {
	var chapters []Chapter
	var currentChapter Chapter

	for _, line := range lines {
		line = strings.TrimSpace(line)

		if num, title, ok := parseChapterLine(line); ok {
			if currentChapter.Text != "" {
				chapters = append(chapters, currentChapter)
			}

			currentChapter = Chapter{
				Number: num,
				Title:  title,
				Text:   "",
			}
		} else {
			if currentChapter.Text != "" {
				currentChapter.Text += "\n\n"
			}
			currentChapter.Text += line
		}
	}

	if currentChapter.Text != "" {
		chapters = append(chapters, currentChapter)
	}

	return chapters
}
