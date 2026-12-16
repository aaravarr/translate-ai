package parser

import "strconv"

var chineseNumbers = map[rune]int{
	'零': 0, '一': 1, '二': 2, '三': 3, '四': 4,
	'五': 5, '六': 6, '七': 7, '八': 8, '九': 9,
	'十': 10, '百': 100, '千': 1000, '万': 10000,
}

func parseNumber(s string) int {
	// 优先处理阿拉伯数字
	if num, err := strconv.Atoi(s); err == nil {
		return num
	}
	return parseChineseNumber(s)
}

func parseChineseNumber(s string) int {
	// 如果是纯数字，直接转换
	if num, err := strconv.Atoi(s); err == nil {
		return num
	}

	// 处理中文数字
	result := 0
	temp := 0
	for _, r := range []rune(s) {
		if num, ok := chineseNumbers[r]; ok {
			if num >= 10 {
				if temp == 0 {
					temp = 1
				}
				result += temp * num
				temp = 0
			} else {
				temp = num
			}
		}
	}
	if temp > 0 {
		result += temp
	}
	return result
}
