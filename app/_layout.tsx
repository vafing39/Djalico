import { LanguageProvider } from "@/contexts/LanguageContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Sentry from "@sentry/react-native";
import { AuthProvider } from "@/contexts/authContext";
import { CguVersionProvider } from "@/contexts/cguVersionContext";
import { CategoryProvider } from "@/contexts/categoryContext";
import { InstructorProvider } from "@/contexts/instructorContext";
import { VideoProvider } from "@/contexts/videoContext";
import { ParcoursProvider } from "@/contexts/parcoursContext";
import { CourseProvider } from "@/contexts/courseContext";
import { UserProvider } from "@/contexts/userContext";
import { LessonProvider } from "@/contexts/lessonContext";
import { SavedProvider } from "@/contexts/savedContext";
import { initSentry } from "@/utils/sentry";

initSentry();

const queryClient = new QueryClient();

function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <LanguageProvider>
        <CguVersionProvider>
        <AuthProvider>
          <CategoryProvider>
          <InstructorProvider>
          <VideoProvider>
            <ParcoursProvider>
              <CourseProvider>
                <UserProvider>
                  <LessonProvider>
                  <SavedProvider>
                    <Stack>
                      <Stack.Screen
                        name="index"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="login"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="register"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="verify-email"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="legal"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="forgot-password"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="reset-password"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="new-password"
                        options={{ headerShown: false, animation: "none" }}
                      />
                      <Stack.Screen
                        name="(protected)"
                        options={{ headerShown: false, animation: "none" }}
                      />
                    </Stack>
                  </SavedProvider>
                  </LessonProvider>
                </UserProvider>
              </CourseProvider>
            </ParcoursProvider>
          </VideoProvider>
          </InstructorProvider>
          </CategoryProvider>
        </AuthProvider>
        </CguVersionProvider>
      </LanguageProvider>
      <StatusBar style="auto" />
    </QueryClientProvider>
  );
}

export default Sentry.wrap(RootLayout);
