import { useQuery } from "@tanstack/react-query";
import { StyleSheet, Switch, Text, View } from "react-native";
import { supabase } from "@/utils/supabase";
import { useLanguage } from "@/hooks/useLanguage";
import { color } from "@/config/adminTheme";
import { formatDuration } from "@/utils/duration";
import type { Category, TagType } from "@/types";
import CategoryLevelPickers from "./CategoryLevelPickers";
import CoverImagePicker from "./CoverImagePicker";
import FormField from "./FormField";
import InstructorPicker from "./InstructorPicker";

type Props = {
  title: string;
  setTitle: (v: string) => void;
  instructorId: string;
  setInstructorId: (v: string) => void;
  categoryId: string;
  setCategoryId: (v: string) => void;
  level: TagType;
  setLevel: (v: TagType) => void;
  totalDurationSeconds: number;
  coverImage: string | null;
  setCoverImage: (v: string | null) => void;
  published: boolean;
  setPublished: (v: boolean) => void;
};

export default function CourseForm({
  title, setTitle,
  instructorId, setInstructorId,
  categoryId, setCategoryId,
  level, setLevel,
  totalDurationSeconds,
  coverImage, setCoverImage,
  published, setPublished,
}: Props) {
  const { t } = useLanguage();
  const { data: categories = [] } = useQuery<Category[]>({
    queryKey: ["categories"],
    queryFn: async () => {
      const { data, error } = await supabase.from("categories").select("id, title, emoji").order("title");
      if (error) throw error;
      return data;
    },
  });

  return (
    <View style={styles.form}>
      <FormField
        label={t("admin.form.title")}
        required
        value={title}
        onChangeText={setTitle}
        placeholder={t("admin.modals.course.titlePlaceholder")}
      />

      <CategoryLevelPickers
        categoryId={categoryId}
        setCategoryId={setCategoryId}
        categories={categories}
        level={level}
        setLevel={setLevel}
      />

      <InstructorPicker instructorId={instructorId} setInstructorId={setInstructorId} />

      <View style={styles.field}>
        <Text style={styles.label}>{t("admin.form.durationTotal")}</Text>
        <Text style={styles.durationValue}>{formatDuration(totalDurationSeconds)}</Text>
        <Text style={styles.fieldHint}>{t("admin.form.durationAuto")}</Text>
      </View>

      <CoverImagePicker coverImage={coverImage} setCoverImage={setCoverImage} />

      <View style={styles.publishRow}>
        <Text style={styles.label}>{t("admin.modals.course.published")}</Text>
        <Switch
          value={published}
          onValueChange={setPublished}
          trackColor={{ false: color.textMuted, true: color.navy }}
          thumbColor={color.white}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  publishRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontSize: 13, fontWeight: "700", color: color.textPrimary },
  field: { gap: 7 },
  durationValue: { fontSize: 15, fontWeight: "700", color: color.textPrimary },
  fieldHint: { fontSize: 12, color: color.textMuted },
});
