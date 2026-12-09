# Dataset description and Autism EDA

## Autism cohorts (inspected; not merged)

| Cohort file | Rows × columns | `Class/ASD` NO | `Class/ASD` YES | Exact duplicate rows | Missing values |
| --- | ---: | ---: | ---: | ---: | --- |
| `datasets/children/Autism-Child-Data.arff` | 292 × 21 | 151 (51.71%) | 141 (48.29%) | 2 | `age` 4, `ethnicity` 43, `relation` 43 |
| `datasets/adolescent/Autism-Adolescent-Data.arff` | 104 × 21 | 41 (39.42%) | 63 (60.58%) | 1 | `ethnicity` 6, `relation` 6 |
| `datasets/adult/Autism-Adult-Data.arff` | 704 × 21 | 515 (73.15%) | 189 (26.85%) | 5 | `age` 2, `ethnicity` 95, `relation` 95 |

### Age quality

- Children: observed ages 4–11; 4 age values missing; descriptor says `4-11 years`.
- Adolescent: observed ages 12–16; descriptor is inconsistent for 7 rows (`12-15 years` rather than `12-16 years`).
- Adult: observed ages 17–383; 2 missing. Eighteen age-17 records conflict with the `18 and more` descriptor; age 383 is an extreme outlier. Do not silently clamp or correct these values. Confirm source data before using age as a predictor or interpreting the cohort.

### Shared columns and dictionary

All three ARFFs contain the same 21 columns in the same order. The descriptions below are based on the paired documentation; where that documentation is insufficient, it is explicitly marked.

| Column(s) | Type / observed range | Documented meaning / caveat |
| --- | --- | --- |
| `A1_Score` … `A10_Score` | Binary 0/1 | AQ-10 item response codes. Actual question wording and which response earns 1 are not included in local files. |
| `age` | Numeric years | Age at data collection. Adult anomalies above need source review. |
| `gender` | `m`, `f` | Male/female in supplied description; this field’s representation is limited. |
| `ethnicity` | Categorical strings | Ethnicity category; missing and vocabulary variants (including `Others`/`others`) exist. |
| `jundice` | `yes`, `no` | Born with jaundice; original field spelling retained. |
| `austim` | `yes`, `no` | Description says immediate family member with PDD; original field spelling retained. Do not reinterpret as subject’s diagnosis. |
| `contry_of_res` | Categorical strings | Country of residence; original field spelling retained; vocabularies vary across cohorts. |
| `used_app_before` | `yes`, `no` | Prior use of screening app. |
| `result` | Numeric 0–10 | Automated score. Verified in all files to equal the sum of ten item columns. |
| `age_desc` | Categorical string | Age-band descriptor; constant in children/adult, inconsistent in adolescent file. |
| `relation` | Categorical strings | Respondent (self/parent/relative/health-care professional/other); same missing counts as ethnicity; child has `Self` and `self`. |
| `Class/ASD` | `NO`, `YES` | Observed `NO` for `result` 0–6 and `YES` for `result` 7–10, across all files. This is a threshold-derived screening proxy, not an independent clinical reference standard or diagnosis. |

### Provenance and licence status

The paired dataset descriptions name Fadi Fayez Thabtah and reference the UCI Machine Learning Repository’s citation policy. The Adult filename and metadata match the [UCI Autism Screening Adult dataset](https://archive.ics.uci.edu/dataset/426/autism%2Bscreening%2Badult), DOI 10.24432/C5F019, whose page states CC BY 4.0. The local adolescent and child descriptions do not state a licence or separate DOI; verify their terms before reusing or redistributing those files. Cite each age-specific dataset and UCI as required by its applicable policy.

## Leakage and evaluation implications

`Class/ASD` is generated from the questionnaire score threshold, and the score is the sum of `A1_Score`–`A10_Score`. Using any of these fields as model inputs would directly expose the label-generating rule. The exploratory Autism pipeline therefore excludes `result` and all ten questionnaire item fields. Its remaining predictors (demographic/context fields) can only model associations with this dataset-specific proxy. These results cannot establish autism detection, diagnostic accuracy, or clinical utility.

There is no participant identifier in the files. A participant-grouped train/test split, repeated-person audit, or reliable check for person overlap across rows is not possible. Row-level stratified splits may overstate generalization if repeat participation exists; report this as a serious limitation. Keep age cohorts separate because age-specific instruments, populations, and distributions differ.

## Dyslexia data status

No Dyslexia dataset or data dictionary was found in the workspace. Required independent data should include age at assessment, administered language/version, consistently collected literacy task measures (letter-sound, word recognition, spelling, reading fluency, phonological awareness; optional response time/error codes), an independently established professionally reviewed reference label, and pseudonymous participant ID for grouped splitting. Source, licence, consent/permission, language exposure, age criteria, task protocol and label provenance must be documented. No Dyslexia model can be trained until data quality and suitability are reviewed.
