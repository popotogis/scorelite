import type { ScoreRecord } from '../types';

/**
 * 動作確認用の4声部アカペラ・サンプル譜面 (Lead / Chorus 1 / Chorus 2 / Bass)
 * Key of C major, 4/4, 4小節のシンプルなコーラス進行 (C - Am - F - G7 - C)
 */
export const SAMPLE_ACAPPELLA_XML = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 3.1 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="3.1">
  <work>
    <work-title>Sample A Cappella (4 Parts)</work-title>
  </work>
  <part-list>
    <score-part id="P1">
      <part-name>Lead</part-name>
      <part-abbreviation>Ld.</part-abbreviation>
    </score-part>
    <score-part id="P2">
      <part-name>Chorus 1</part-name>
      <part-abbreviation>Ch.1</part-abbreviation>
    </score-part>
    <score-part id="P3">
      <part-name>Chorus 2</part-name>
      <part-abbreviation>Ch.2</part-abbreviation>
    </score-part>
    <score-part id="P4">
      <part-name>Bass</part-name>
      <part-abbreviation>Bs.</part-abbreviation>
    </score-part>
  </part-list>

  <!-- Part 1: Lead -->
  <part id="P1">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <direction placement="above">
        <direction-type>
          <metronome><beat-unit>quarter</beat-unit><per-minute>100</per-minute></metronome>
        </direction-type>
        <sound tempo="100"/>
      </direction>
      <note>
        <pitch><step>E</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>La</text></lyric>
      </note>
      <note>
        <pitch><step>G</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
      <note>
        <pitch><step>E</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
      <note>
        <pitch><step>D</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>ah</text></lyric>
      </note>
      <note>
        <pitch><step>E</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
      <note>
        <pitch><step>D</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
    </measure>
    <measure number="3">
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
      <note>
        <pitch><step>A</step><octave>4</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
      <note>
        <pitch><step>B</step><octave>4</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
      <note>
        <pitch><step>D</step><octave>5</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>la</text></lyric>
      </note>
    </measure>
    <measure number="4">
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>ah</text></lyric>
      </note>
      <barline location="right"><bar-style>light-heavy</bar-style></barline>
    </measure>
  </part>

  <!-- Part 2: Chorus 1 -->
  <part id="P2">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note>
        <pitch><step>C</step><octave>5</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>Ooh</text></lyric>
      </note>
      <note>
        <pitch><step>B</step><octave>4</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>A</step><octave>4</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
    </measure>
    <measure number="3">
      <note>
        <pitch><step>A</step><octave>4</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
      <note>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
    </measure>
    <measure number="4">
      <note>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
      <barline location="right"><bar-style>light-heavy</bar-style></barline>
    </measure>
  </part>

  <!-- Part 3: Chorus 2 -->
  <part id="P3">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>G</sign><line>2</line></clef>
      </attributes>
      <note>
        <pitch><step>G</step><octave>4</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>Ooh</text></lyric>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
    </measure>
    <measure number="3">
      <note>
        <pitch><step>F</step><octave>4</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
      <note>
        <pitch><step>F</step><octave>4</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
    </measure>
    <measure number="4">
      <note>
        <pitch><step>E</step><octave>4</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>ooh</text></lyric>
      </note>
      <barline location="right"><bar-style>light-heavy</bar-style></barline>
    </measure>
  </part>

  <!-- Part 4: Bass -->
  <part id="P4">
    <measure number="1">
      <attributes>
        <divisions>2</divisions>
        <key><fifths>0</fifths></key>
        <time><beats>4</beats><beat-type>4</beat-type></time>
        <clef><sign>F</sign><line>4</line></clef>
      </attributes>
      <note>
        <pitch><step>C</step><octave>3</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>Dum</text></lyric>
      </note>
      <note>
        <pitch><step>G</step><octave>2</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
      <note>
        <pitch><step>C</step><octave>3</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
      <note>
        <pitch><step>B</step><octave>2</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
    </measure>
    <measure number="2">
      <note>
        <pitch><step>A</step><octave>2</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>Dum</text></lyric>
      </note>
      <note>
        <pitch><step>E</step><octave>2</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
      <note>
        <pitch><step>A</step><octave>2</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
      <note>
        <pitch><step>G</step><octave>2</octave></pitch>
        <duration>2</duration><type>quarter</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
    </measure>
    <measure number="3">
      <note>
        <pitch><step>F</step><octave>2</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>Dum</text></lyric>
      </note>
      <note>
        <pitch><step>G</step><octave>2</octave></pitch>
        <duration>4</duration><type>half</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
    </measure>
    <measure number="4">
      <note>
        <pitch><step>C</step><octave>3</octave></pitch>
        <duration>8</duration><type>whole</type>
        <lyric number="1"><text>dum</text></lyric>
      </note>
      <barline location="right"><bar-style>light-heavy</bar-style></barline>
    </measure>
  </part>
</score-partwise>
`;

export const SAMPLE_SCORE_RECORD: ScoreRecord = {
  id: 'sample-acappella-4parts',
  title: 'Sample A Cappella (4 Parts)',
  fileName: 'sample-acappella.musicxml',
  xml: SAMPLE_ACAPPELLA_XML,
  addedAt: 0,
  isSample: true,
};
